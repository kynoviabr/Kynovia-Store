import { Suspense } from "react";
import Link from "next/link";
import { CheckCircle2, Users } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarData, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FecharMes, PagarComissao } from "./componentes";
import { FormularioFiltro } from "@/components/formulario-filtro";

export default function PaginaComissoes({ searchParams }: PageProps<"/comissoes">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const nomeMes = (mes: string) =>
  new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-01T00:00:00Z`));

async function Conteudo({ searchParams }: { searchParams: PageProps<"/comissoes">["searchParams"] }) {
  const sessao = await exigirLoja();
  const busca = await searchParams;
  const atual = hojeSP().slice(0, 7);
  const pedido = (Array.isArray(busca.mes) ? busca.mes[0] : busca.mes) ?? "";
  const mes = /^\d{4}-\d{2}$/.test(pedido) && pedido <= atual ? pedido : atual;

  const supabase = await criarClienteServidor();
  const [{ data: linhas, error }, { data: formas }] = await Promise.all([
    supabase.rpc("resumo_comissoes", { p_mes: `${mes}-01` }),
    supabase.from("formas_pagamento").select("id, nome, tipo").eq("ativa", true).not("tipo", "in", "(fiado,credito_loja)").order("criada_em"),
  ]);
  const fechado = Boolean(linhas?.[0]?.fechado);
  const total = (linhas ?? []).reduce((s, l) => s + Number(l.comissao), 0);
  const vendido = (linhas ?? []).reduce((s, l) => s + Number(l.base), 0);
  const dono = sessao.papel === "dono";

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">Comissões</h1>
          <p className="text-sm text-muted-foreground">
            {sessao.papel === "caixa" ? "Sua comissão no mês." : "Comissão de cada vendedor sobre o total vendido, já com descontos."}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <FormularioFiltro action="/comissoes" className="flex items-end gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="mes">Mês</Label>
              <Input id="mes" name="mes" type="month" defaultValue={mes} max={atual} className="h-9" />
            </div>
            <Button type="submit" variant="outline" className="h-9">
              Ver
            </Button>
          </FormularioFiltro>
          {dono && (
            <Button asChild variant="outline" className="h-9">
              <Link href="/configuracoes/vendedores">
                <Users aria-hidden />
                Vendedores
              </Link>
            </Button>
          )}
        </div>
      </header>

      {fechado ? (
        <p className="flex items-center gap-2 rounded-xl border border-success/20 bg-success-bg px-4 py-3 text-sm text-success">
          <CheckCircle2 className="size-4" aria-hidden />
          Comissões de {nomeMes(mes)} fechadas. Os números não mudam mais.
        </p>
      ) : (
        dono &&
        (linhas ?? []).some((l) => l.vendas > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-info/20 bg-info-bg px-4 py-3 text-sm">
            <p>Mês aberto: os números mudam com novas vendas, cancelamentos e trocas de vendedor.</p>
            <FecharMes mes={mes} rotulo={nomeMes(mes)} atual={mes === atual} />
          </div>
        )
      )}

      {error ? (
        <EstadoErro titulo="Não foi possível carregar as comissões." />
      ) : !(linhas ?? []).some((l) => l.vendas > 0) ? (
        <EstadoVazio titulo={`Nenhuma venda em ${nomeMes(mes)}`} descricao="A comissão aparece aqui conforme as vendas acontecem." />
      ) : (
        <Card className="shadow-card">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vendedor</TableHead>
                  <TableHead className="text-right">Vendas</TableHead>
                  <TableHead className="text-right">Bruto</TableHead>
                  <TableHead className="text-right">Descontos</TableHead>
                  <TableHead className="text-right">Base</TableHead>
                  <TableHead className="text-right">Comissão</TableHead>
                  {fechado && <TableHead>Pagamento</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(linhas ?? []).map((l) => (
                  <TableRow key={l.vendedor_id}>
                    <TableCell>
                      <Link href={`/comissoes/${l.vendedor_id}?mes=${mes}`} className="font-medium hover:underline">
                        {l.nome}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {String(l.percentual).replace(".", ",")}% hoje
                        {!l.ativo && " · inativo"}
                      </p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{l.vendas}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarMoeda(Number(l.bruto))}</TableCell>
                    <TableCell className="text-right tabular-nums">{Number(l.descontos) ? formatarMoeda(Number(l.descontos)) : "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarMoeda(Number(l.base))}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatarMoeda(Number(l.comissao))}</TableCell>
                    {fechado && (
                      <TableCell>
                        {l.pago_em ? (
                          <Badge variant="outline" className="border-success/40 bg-success-bg text-success">
                            Pago em {formatarData(`${l.pago_em}T12:00:00`)}
                          </Badge>
                        ) : Number(l.comissao) > 0 ? (
                          dono ? (
                            <PagarComissao
                              mes={mes}
                              vendedor={l.vendedor_id}
                              nome={l.nome}
                              valor={Number(l.comissao)}
                              formas={(formas ?? []).map((f) => ({ id: f.id, nome: f.nome }))}
                              hoje={hojeSP()}
                            />
                          ) : (
                            <span className="text-sm text-muted-foreground">A pagar</span>
                          )
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {sessao.papel !== "caixa" && (
              <p className="mt-4 text-right text-sm">
                Base {formatarMoeda(vendido)} · <span className="font-medium">Comissões {formatarMoeda(total)}</span>
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
