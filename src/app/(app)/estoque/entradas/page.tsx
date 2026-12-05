import { Suspense } from "react";
import Link from "next/link";
import { PackagePlus } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio, SemPermissao } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarData, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarLocais } from "../dados";

export default function PaginaEntradas() {
  return (
    <Suspense fallback={<EstadoCarregando linhas={5} />}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") {
    return <SemPermissao descricao="Entradas são de dono e gerente." link={{ href: "/estoque", texto: "Ver estoque" }} />;
  }
  const supabase = await criarClienteServidor();
  const [{ data: entradas, error }, { locais }] = await Promise.all([
    supabase
      .from("entradas")
      .select("id, data, fornecedor, documento, estado, total, itens, unidades, local_id")
      .order("data", { ascending: false })
      .order("criada_em", { ascending: false })
      .limit(100),
    carregarLocais(),
  ]);
  const nomeLocal = Object.fromEntries(locais.map((l) => [l.id, l.nome]));

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Entradas</h1>
          <p className="text-sm text-muted-foreground">Mercadoria recebida. Cada entrada soma no estoque e atualiza o custo médio.</p>
        </div>
        <Button asChild>
          <Link href="/estoque/entradas/nova">
            <PackagePlus aria-hidden />
            Nova entrada
          </Link>
        </Button>
      </header>
      {error ? (
        <EstadoErro titulo="Não foi possível carregar as entradas." />
      ) : !entradas?.length ? (
        <EstadoVazio
          titulo="Nenhuma entrada registrada"
          descricao="Quando a mercadoria chegar, registre aqui bipando os produtos."
          acao={
            <Button asChild>
              <Link href="/estoque/entradas/nova">Nova entrada</Link>
            </Button>
          }
        />
      ) : (
        <Card className="shadow-card">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Fornecedor</TableHead>
                  <TableHead>Local</TableHead>
                  <TableHead className="text-right">Unidades</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entradas.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <Link href={`/estoque/entradas/${e.id}`} className="font-medium hover:underline">
                        {formatarData(`${e.data}T12:00:00`)}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {e.fornecedor ?? <span className="text-muted-foreground">Sem fornecedor</span>}
                      {e.documento && <p className="text-xs text-muted-foreground">Doc. {e.documento}</p>}
                    </TableCell>
                    <TableCell>{nomeLocal[e.local_id] ?? ""}</TableCell>
                    <TableCell className="text-right tabular-nums">{e.unidades}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarMoeda(Number(e.total))}</TableCell>
                    <TableCell>
                      {e.estado === "cancelada" ? (
                        <Badge variant="outline" className="text-muted-foreground">
                          Cancelada
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-success/40 bg-success-bg text-success">
                          Confirmada
                        </Badge>
                      )}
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
