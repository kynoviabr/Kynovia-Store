import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TIPOS } from "@/lib/catalogo";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarLocais, carregarNomesEquipe } from "../../dados";
import { FechamentoContagem } from "./fechamento";
import { LeituraContagem } from "./leitura";

export default function PaginaContagem({ params }: PageProps<"/estoque/contagens/[id]">) {
  return (
    <Suspense fallback={<EstadoCarregando linhas={5} />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/estoque/contagens/[id]">["params"] }) {
  const sessao = await exigirLoja();
  const gestao = sessao.papel !== "caixa";
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <EstadoVazio titulo="Contagem não encontrada" />;
  const supabase = await criarClienteServidor();
  const [{ data: c, error }, { locais }, nomes] = await Promise.all([
    supabase
      .from("contagens")
      .select(
        "id, tipo, estado, origem, arquivo, local_id, aberta_por, aberta_em, fechada_por, fechada_em, tipo_produto, marcas(nome), contagens_itens(variacao_id, contado, saldo_sistema, custo, atualizado_em, variacoes(nome, produtos(nome, marcas(nome))))",
      )
      .eq("id", id)
      .maybeSingle(),
    carregarLocais(),
    carregarNomesEquipe(),
  ]);
  if (error) return <EstadoErro titulo="Não foi possível carregar a contagem." />;
  if (!c) return <EstadoVazio titulo="Contagem não encontrada" descricao="Ela pode ter sido fechada. Veja a lista de contagens." />;

  const local = locais.find((l) => l.id === c.local_id)?.nome ?? "";
  const filtro = [c.marcas?.nome, c.tipo_produto ? TIPOS[c.tipo_produto as keyof typeof TIPOS] : null].filter(Boolean).join(" · ");
  const itens = [...c.contagens_itens].sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em));
  const descricao = (i: (typeof itens)[number]) =>
    [i.variacoes?.produtos?.marcas?.nome, i.variacoes?.produtos?.nome, i.variacoes?.nome].filter(Boolean).join(" · ");

  return (
    <>
      <header className="space-y-2">
        <Link href="/estoque/contagens" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          Contagens
        </Link>
        <h1 className="flex items-center gap-2 text-2xl">
          {c.tipo === "inicial" ? "Contagem inicial" : "Conferência"} · {local}
          {c.estado !== "aberta" && (
            <Badge variant="outline" className={c.estado === "fechada" ? "border-success/40 bg-success-bg text-success" : "text-muted-foreground"}>
              {c.estado === "fechada" ? "Fechada" : "Cancelada"}
            </Badge>
          )}
        </h1>
        <p className="text-sm text-muted-foreground">
          {[
            filtro || (c.tipo === "periodica" ? "Todos os produtos" : null),
            c.origem === "planilha" ? `Planilha ${c.arquivo ?? ""}` : null,
            `Aberta por ${c.aberta_por ? (nomes[c.aberta_por] ?? "") : ""} em ${formatarDataHora(c.aberta_em)}`,
            c.fechada_em ? `${c.estado === "fechada" ? "Fechada" : "Cancelada"} por ${c.fechada_por ? (nomes[c.fechada_por] ?? "") : ""} em ${formatarDataHora(c.fechada_em)}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>

      {c.estado === "aberta" ? (
        <>
          <LeituraContagem
            contagem={c.id}
            iniciais={itens.filter((i) => i.contado > 0).map((i) => ({ variacao_id: i.variacao_id, descricao: descricao(i), contado: i.contado }))}
          />
          {gestao && <FechamentoContagem contagem={c.id} inicial={c.tipo === "inicial"} />}
          {!gestao && <p className="text-sm text-muted-foreground">O dono ou o gerente fecha a contagem quando todos terminarem.</p>}
        </>
      ) : !itens.length ? (
        <EstadoVazio titulo="Nenhum produto nesta contagem" />
      ) : (
        <Card className="shadow-card">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-right">Sistema</TableHead>
                  <TableHead className="text-right">Contado</TableHead>
                  <TableHead className="text-right">Diferença</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.map((i) => {
                  const diferenca = i.contado - (i.saldo_sistema ?? 0);
                  return (
                    <TableRow key={i.variacao_id}>
                      <TableCell>{descricao(i)}</TableCell>
                      <TableCell className="text-right tabular-nums">{i.saldo_sistema ?? "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{i.contado}</TableCell>
                      <TableCell className={diferenca < 0 ? "text-right text-destructive tabular-nums" : "text-right tabular-nums"}>
                        {diferenca > 0 ? `+${diferenca}` : diferenca}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {i.custo === null || c.tipo === "inicial" ? "—" : formatarMoeda(diferenca * Number(i.custo))}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
