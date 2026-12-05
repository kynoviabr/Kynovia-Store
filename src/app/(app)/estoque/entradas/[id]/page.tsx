import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio, SemPermissao } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarData, formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarLocais, carregarNomesEquipe } from "../../dados";
import { CancelarEntrada } from "./cancelar";

export default function PaginaEntrada(props: PageProps<"/estoque/entradas/[id]">) {
  return (
    <Suspense fallback={<EstadoCarregando linhas={5} />}>
      <Conteudo {...props} />
    </Suspense>
  );
}

async function Conteudo({ params, searchParams }: PageProps<"/estoque/entradas/[id]">) {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") {
    return <SemPermissao descricao="Entradas são de dono e gerente." link={{ href: "/estoque", texto: "Ver estoque" }} />;
  }
  const [{ id }, busca] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <EstadoVazio titulo="Entrada não encontrada" />;
  const supabase = await criarClienteServidor();
  const [{ data: e, error }, { locais }, nomes] = await Promise.all([
    supabase
      .from("entradas")
      .select("*, entradas_itens(id, quantidade, custo_unitario, variacoes(nome, ean, codigo, produtos(nome, marcas(nome))))")
      .eq("id", id)
      .maybeSingle(),
    carregarLocais(),
    carregarNomesEquipe(),
  ]);
  if (error) return <EstadoErro titulo="Não foi possível carregar a entrada." />;
  if (!e) return <EstadoVazio titulo="Entrada não encontrada" />;
  const local = locais.find((l) => l.id === e.local_id)?.nome ?? "";

  return (
    <>
      <header className="space-y-2">
        <Link href="/estoque/entradas" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          Entradas
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl">
              Entrada de {formatarData(`${e.data}T12:00:00`)}
              {e.estado === "cancelada" && (
                <Badge variant="outline" className="text-muted-foreground">
                  Cancelada
                </Badge>
              )}
            </h1>
            <p className="text-sm text-muted-foreground">
              {[e.fornecedor, e.documento ? `Doc. ${e.documento}` : null, local].filter(Boolean).join(" · ")}
            </p>
            <p className="text-xs text-muted-foreground">
              Registrada por {e.criada_por ? (nomes[e.criada_por] ?? "") : ""} em {formatarDataHora(e.criada_em)}
            </p>
          </div>
          {e.estado === "confirmada" && <CancelarEntrada id={e.id} />}
        </div>
      </header>
      {primeiroValor(busca.salva) === "1" && e.estado === "confirmada" && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-success/20 bg-success-bg px-4 py-3 text-sm text-success">
          <CheckCircle2 className="size-4" aria-hidden />
          Entrada registrada. O estoque e o custo médio foram atualizados.
        </p>
      )}
      {e.estado === "cancelada" && (
        <p className="rounded-md bg-subtle px-3 py-2 text-sm">
          Cancelada por {e.cancelada_por ? (nomes[e.cancelada_por] ?? "") : ""} em {formatarDataHora(e.cancelada_em)}: {e.motivo_cancelamento}
        </p>
      )}
      {e.observacao && <p className="text-sm">{e.observacao}</p>}
      <Card className="shadow-card">
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead className="text-right">Quantidade</TableHead>
                <TableHead className="text-right">Custo unitário</TableHead>
                <TableHead className="text-right">Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {e.entradas_itens.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>
                    <p className="font-medium">
                      {[i.variacoes?.produtos?.marcas?.nome, i.variacoes?.produtos?.nome, i.variacoes?.nome].filter(Boolean).join(" · ")}
                    </p>
                    <p className="text-xs text-muted-foreground">{i.variacoes?.ean ?? i.variacoes?.codigo}</p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{i.quantidade}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarMoeda(Number(i.custo_unitario))}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarMoeda(i.quantidade * Number(i.custo_unitario))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="mt-4 flex justify-end gap-6 text-sm">
            <span>{e.unidades} unidades</span>
            <span className="font-medium">Total {formatarMoeda(Number(e.total))}</span>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

const primeiroValor = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
