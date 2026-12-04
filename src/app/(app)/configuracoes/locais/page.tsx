import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarLocais } from "@/app/(app)/estoque/dados";
import { FormularioLocal } from "./formulario-local";

export default function PaginaLocais() {
  return (
    <Suspense fallback={<EstadoCarregando linhas={3} />}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") {
    return <SemPermissao descricao="Só o dono cria e altera locais de estoque." link={{ href: "/configuracoes", texto: "Voltar para Configurações" }} />;
  }
  const supabase = await criarClienteServidor();
  const [{ locais, erro }, { data: saldos }] = await Promise.all([carregarLocais(), supabase.from("saldos").select("local_id, quantidade")]);
  if (erro) return <EstadoErro titulo="Não foi possível carregar os locais." />;
  const unidades: Record<string, number> = {};
  for (const s of saldos ?? []) unidades[s.local_id] = (unidades[s.local_id] ?? 0) + s.quantidade;

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">Locais de estoque</h1>
          <p className="text-sm text-muted-foreground">Onde a mercadoria fica. A venda baixa do local que vende.</p>
        </div>
        <FormularioLocal />
      </header>
      <Card className="shadow-card">
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Local</TableHead>
                <TableHead className="text-right">Unidades</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {locais.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-medium">
                    {l.nome}
                    <span className="ml-2 inline-flex gap-1">
                      {l.padrao && <Badge variant="outline">Padrão</Badge>}
                      {l.vende && <Badge variant="outline" className="border-success/40 bg-success-bg text-success">Vende</Badge>}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{unidades[l.id] ?? 0}</TableCell>
                  <TableCell>{l.ativo ? "Ativo" : <span className="text-muted-foreground">Inativo</span>}</TableCell>
                  <TableCell className="text-right">
                    <FormularioLocal key={`${l.nome}-${l.vende}-${l.ativo}`} local={l} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
