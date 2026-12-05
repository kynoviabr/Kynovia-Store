import { Suspense } from "react";
import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { EstadoCarregando, EstadoErro } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarNomesEquipe } from "../estoque/dados";
import { carregarResumoCaixa } from "../pdv/dados";
import { AberturaCaixa, FechamentoCaixa, MovimentoCaixa } from "./componentes";

export default function PaginaCaixa() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  const gestao = sessao.papel !== "caixa";
  const supabase = await criarClienteServidor();
  const [{ resumo, erro }, nomes, anteriores, movimentos] = await Promise.all([
    carregarResumoCaixa(),
    carregarNomesEquipe(),
    gestao
      ? supabase
          .from("caixas")
          .select("id, aberto_em, fechado_em, aberto_por, fechado_por, dinheiro_esperado, dinheiro_contado, diferenca")
          .eq("estado", "fechado")
          .order("fechado_em", { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] as never[] }),
    supabase.from("caixa_movimentos").select("id, tipo, valor, motivo, quem, quando").order("quando", { ascending: false }).limit(50),
  ]);
  if (erro) return <EstadoErro titulo="Não foi possível carregar o caixa." />;
  const movAbertos = resumo ? (movimentos.data ?? []) : [];

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">Caixa</h1>
          <p className="text-sm text-muted-foreground">
            {resumo
              ? `Aberto por ${nomes[resumo.aberto_por] ?? ""} em ${formatarDataHora(resumo.aberto_em)}`
              : "Abra o caixa no começo do dia e feche no fim, contando o dinheiro."}
          </p>
        </div>
        {resumo && (
          <div className="flex flex-wrap gap-2">
            <MovimentoCaixa tipo="sangria" />
            <MovimentoCaixa tipo="suprimento" />
            <Button asChild>
              <Link href="/pdv">
                <ShoppingCart aria-hidden />
                Ir para o PDV
              </Link>
            </Button>
          </div>
        )}
      </header>

      {!resumo ? (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Abrir caixa</CardTitle>
          </CardHeader>
          <CardContent>
            <AberturaCaixa />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="font-heading text-base">Resumo</CardTitle>
              <CardDescription>
                {resumo.vendas} {resumo.vendas === 1 ? "venda" : "vendas"} · {formatarMoeda(Number(resumo.total_vendas))}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="space-y-1 text-sm">
                {resumo.formas.map((f) => (
                  <div key={f.id} className="flex justify-between">
                    <dt>
                      {f.nome}
                      {f.tipo === "fiado" && <span className="text-muted-foreground"> (a receber)</span>}
                    </dt>
                    <dd className="tabular-nums">{formatarMoeda(Number(f.valor))}</dd>
                  </div>
                ))}
              </dl>
              <dl className="mt-4 space-y-1 border-t pt-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Fundo de troco</dt>
                  <dd className="tabular-nums">{formatarMoeda(Number(resumo.fundo))}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Suprimentos</dt>
                  <dd className="tabular-nums">{formatarMoeda(Number(resumo.suprimento))}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Sangrias</dt>
                  <dd className="tabular-nums">− {formatarMoeda(Number(resumo.sangria))}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Troco dado</dt>
                  <dd className="tabular-nums">− {formatarMoeda(Number(resumo.troco))}</dd>
                </div>
                <div className="flex justify-between font-medium">
                  <dt>Dinheiro esperado na gaveta</dt>
                  <dd className="tabular-nums">{formatarMoeda(Number(resumo.dinheiro))}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="font-heading text-base">Fechar caixa</CardTitle>
              <CardDescription>Conte o dinheiro da gaveta. Pix e cartões são conferidos com a maquininha.</CardDescription>
            </CardHeader>
            <CardContent>
              <FechamentoCaixa esperado={Number(resumo.dinheiro)} />
            </CardContent>
          </Card>
        </div>
      )}

      {movAbertos.length > 0 && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Sangrias e suprimentos</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quando</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Motivo</TableHead>
                  <TableHead>Quem</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movAbertos.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{formatarDataHora(m.quando)}</TableCell>
                    <TableCell>{m.tipo === "sangria" ? "Sangria" : "Suprimento"}</TableCell>
                    <TableCell>{m.motivo}</TableCell>
                    <TableCell>{m.quem ? (nomes[m.quem] ?? "") : ""}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarMoeda(Number(m.valor))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {gestao && (anteriores.data ?? []).length > 0 && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Caixas fechados</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Aberto</TableHead>
                  <TableHead>Fechado</TableHead>
                  <TableHead className="text-right">Esperado</TableHead>
                  <TableHead className="text-right">Contado</TableHead>
                  <TableHead className="text-right">Diferença</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(anteriores.data ?? []).map((c) => {
                  const d = Number(c.diferenca ?? 0);
                  return (
                    <TableRow key={c.id}>
                      <TableCell>
                        {formatarDataHora(c.aberto_em)}
                        <p className="text-xs text-muted-foreground">{c.aberto_por ? nomes[c.aberto_por] : ""}</p>
                      </TableCell>
                      <TableCell>
                        {formatarDataHora(c.fechado_em)}
                        <p className="text-xs text-muted-foreground">{c.fechado_por ? nomes[c.fechado_por] : ""}</p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatarMoeda(Number(c.dinheiro_esperado))}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatarMoeda(Number(c.dinheiro_contado))}</TableCell>
                      <TableCell className="text-right">
                        {d === 0 ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <Badge variant="outline" className={d < 0 ? "border-warning/40 bg-warning-bg text-warning" : ""}>
                            {d > 0 ? "Sobra " : "Falta "}
                            {formatarMoeda(Math.abs(d))}
                          </Badge>
                        )}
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
