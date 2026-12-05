import { Suspense } from "react";
import Link from "next/link";
import { FileSpreadsheet } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarDataHora } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarMarcas } from "../../produtos/dados";
import { carregarLocais, carregarNomesEquipe } from "../dados";
import { NovaContagem } from "./nova-contagem";

export default function PaginaContagens() {
  return (
    <Suspense fallback={<EstadoCarregando linhas={5} />}>
      <Conteudo />
    </Suspense>
  );
}

const ESTADOS: Record<string, { rotulo: string; classe: string }> = {
  aberta: { rotulo: "Aberta", classe: "border-info/40 bg-info-bg text-info" },
  fechada: { rotulo: "Fechada", classe: "border-success/40 bg-success-bg text-success" },
  cancelada: { rotulo: "Cancelada", classe: "text-muted-foreground" },
};

async function Conteudo() {
  const sessao = await exigirLoja();
  const gestao = sessao.papel !== "caixa";
  const supabase = await criarClienteServidor();
  const [{ data: contagens, error }, { locais }, { marcas }, nomes, { count: movimentos }] = await Promise.all([
    supabase
      .from("contagens")
      .select("id, tipo, estado, origem, arquivo, local_id, aberta_por, aberta_em, fechada_em, marca_id, tipo_produto")
      .order("aberta_em", { ascending: false })
      .limit(100),
    carregarLocais(),
    carregarMarcas(),
    carregarNomesEquipe(),
    supabase.from("movimentos").select("id", { count: "exact", head: true }),
  ]);
  const nomeLocal = Object.fromEntries(locais.map((l) => [l.id, l.nome]));
  const nomeMarca = Object.fromEntries(marcas.map((m) => [m.id, m.nome]));
  const semEstoque = gestao && !movimentos;

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Contagens</h1>
          <p className="text-sm text-muted-foreground">
            {gestao ? "Contagem inicial para começar e conferências para acertar o estoque." : "Escolha uma contagem aberta para ajudar a bipar."}
          </p>
        </div>
        {gestao && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/estoque/contagens/importar">
                <FileSpreadsheet aria-hidden />
                Contagem inicial por planilha
              </Link>
            </Button>
            <NovaContagem
              locais={locais.filter((l) => l.ativo)}
              marcas={marcas.map((m) => ({ id: m.id, nome: m.nome }))}
              tipoInicial={semEstoque ? "inicial" : "periodica"}
            />
          </div>
        )}
      </header>
      {error ? (
        <EstadoErro titulo="Não foi possível carregar as contagens." />
      ) : !contagens?.length ? (
        <EstadoVazio
          titulo={gestao ? "Nenhuma contagem ainda" : "Nenhuma contagem aberta"}
          descricao={gestao ? "Comece pela contagem inicial: pela planilha ou bipando os produtos." : "Quando o dono ou o gerente abrir uma contagem, ela aparece aqui."}
        />
      ) : (
        <Card className="shadow-card">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Aberta em</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Local</TableHead>
                  <TableHead>Quem abriu</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contagens.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <Link href={`/estoque/contagens/${c.id}`} className="font-medium hover:underline">
                        {formatarDataHora(c.aberta_em)}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {c.tipo === "inicial" ? "Contagem inicial" : "Conferência"}
                      <p className="text-xs text-muted-foreground">
                        {c.origem === "planilha"
                          ? `Planilha ${c.arquivo ?? ""}`
                          : [c.marca_id ? nomeMarca[c.marca_id] : null, c.tipo_produto].filter(Boolean).join(" · ") || "Tudo"}
                      </p>
                    </TableCell>
                    <TableCell>{nomeLocal[c.local_id] ?? ""}</TableCell>
                    <TableCell>{c.aberta_por ? (nomes[c.aberta_por] ?? "") : ""}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={ESTADOS[c.estado]?.classe}>
                        {ESTADOS[c.estado]?.rotulo ?? c.estado}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
