import { Suspense } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, Repeat } from "lucide-react";
import { CabecalhoOrdenavel } from "@/components/cabecalho-ordenavel";
import { lerOrdem, ordenar } from "@/lib/ordenacao";
import { Abas } from "@/components/abas";
import { EstadoCarregando, EstadoErro, EstadoVazio, SemPermissao } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarData, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarResumoCaixa } from "../pdv/dados";
import { BaixarDespesas, CancelarDespesa, Categorias, FormularioRecorrente, GRUPOS, NovaDespesa, PagarDespesa } from "./componentes";
import { FormularioFiltro } from "@/components/formulario-filtro";

const ABAS = { a_pagar: "A pagar", pagas: "Pagas no mês", recorrentes: "Recorrentes" } as const;
const ICONES = { a_pagar: CalendarClock, pagas: CheckCircle2, recorrentes: Repeat };
type Aba = keyof typeof ABAS;
const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const dataCurta = (d: string | null) => (d ? formatarData(`${d}T12:00:00`) : "");

export default function PaginaDespesas({ searchParams }: PageProps<"/despesas">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const COLUNAS = ["data", "descricao", "categoria", "valor"] as const;

async function Conteudo({ searchParams }: { searchParams: PageProps<"/despesas">["searchParams"] }) {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return <SemPermissao descricao="Despesas são de dono e gerente." link={{ href: "/pdv", texto: "Ir para o PDV" }} />;
  const busca = await searchParams;
  const valor = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const aba: Aba = valor(busca.aba) in ABAS ? (valor(busca.aba) as Aba) : "a_pagar";
  const hoje = hojeSP();
  const mes = /^\d{4}-\d{2}$/.test(valor(busca.mes)) ? valor(busca.mes) : hoje.slice(0, 7);
  const fimMes = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10);

  const supabase = await criarClienteServidor();
  // Gera as contas do mês das recorrentes (uma vez por mês, sem rotina agendada).
  await supabase.rpc("gerar_recorrentes");
  const [{ data: categorias }, { data: formas }, { resumo }, lista] = await Promise.all([
    supabase.from("categorias_despesa").select("id, nome, grupo, ativa").order("nome"),
    supabase.from("formas_pagamento").select("id, nome, tipo").eq("ativa", true).not("tipo", "in", "(fiado,credito_loja)").order("criada_em"),
    carregarResumoCaixa(),
    aba === "recorrentes"
      ? supabase.from("despesas_recorrentes").select("id, categoria_id, descricao, valor_previsto, dia_vencimento, valor_fixo, ativa").order("dia_vencimento")
      : aba === "pagas"
        ? supabase
            .from("despesas")
            .select("id, categoria_id, descricao, valor_previsto, valor_pago, vencimento, data_pagamento, forma_id, estado, sangria_id")
            .eq("estado", "paga")
            .gte("data_pagamento", `${mes}-01`)
            .lte("data_pagamento", fimMes)
            .order("data_pagamento", { ascending: false })
        : supabase
            .from("despesas")
            .select("id, categoria_id, descricao, valor_previsto, valor_pago, vencimento, data_pagamento, forma_id, estado, sangria_id")
            .eq("estado", "a_pagar")
            .order("vencimento"),
  ]);
  if (lista.error) return <EstadoErro titulo="Não foi possível carregar as despesas." />;
  const cats = (categorias ?? []).map((c) => ({ ...c }));
  const nomeCat = Object.fromEntries(cats.map((c) => [c.id, c.nome]));
  const grupoCat = Object.fromEntries(cats.map((c) => [c.id, c.grupo]));
  const nomeForma = Object.fromEntries((formas ?? []).map((f) => [f.id, f.nome]));
  type Linha = { id: string; categoria_id: string; descricao: string; valor_previsto: number; valor_pago?: number | null; vencimento?: string | null; data_pagamento?: string | null; forma_id?: string | null; sangria_id?: number | null };
  const ordem = lerOrdem(busca, COLUNAS, { coluna: "data", dir: aba === "pagas" ? "desc" : "asc" });
  const despesas = ordenar((aba === "recorrentes" ? [] : (lista.data ?? [])) as Linha[], ordem, {
    data: (d) => (aba === "pagas" ? d.data_pagamento : d.vencimento),
    descricao: (d) => d.descricao,
    categoria: (d) => nomeCat[d.categoria_id],
    valor: (d) => Number(aba === "pagas" ? d.valor_pago : d.valor_previsto),
  });
  const cab = { ordem, caminho: "/despesas", busca };
  const total = despesas.reduce((s, d) => s + Number(aba === "pagas" ? d.valor_pago : d.valor_previsto), 0);
  const vencidas = aba === "a_pagar" ? despesas.filter((d) => (d.vencimento ?? "") < hoje).length : 0;

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">Despesas</h1>
          <p className="text-sm text-muted-foreground">O que a loja paga para funcionar. As pagas entram no DRE na data do pagamento.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Categorias categorias={cats} />
          <FormularioRecorrente categorias={cats} />
          <NovaDespesa categorias={cats} formas={formas ?? []} tenantId={sessao.tenantId} hoje={hoje} caixaAberto={Boolean(resumo)} />
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <Abas
          rotulo="Situação"
          itens={(Object.keys(ABAS) as Aba[]).map((a) => ({
            href: `/despesas?aba=${a}${a === "pagas" ? `&mes=${mes}` : ""}`,
            rotulo: ABAS[a],
            ativa: a === aba,
            icone: ICONES[a],
          }))}
        />
        {aba === "pagas" && (
          <FormularioFiltro action="/despesas" className="ml-auto flex items-end gap-2">
            <input type="hidden" name="aba" value="pagas" />
            <Label htmlFor="mes" className="sr-only">
              Mês
            </Label>
            <Input id="mes" name="mes" type="month" defaultValue={mes} max={hoje.slice(0, 7)} className="h-9 bg-card" />
            <Button type="submit" size="sm" variant="outline">
              Ver
            </Button>
          </FormularioFiltro>
        )}
      </div>
      {vencidas > 0 && (
        <p className="flex items-center gap-2 rounded-xl border border-warning/20 bg-warning-bg px-4 py-3 text-sm">
          <AlertTriangle className="size-4 text-warning" aria-hidden />
          {vencidas} {vencidas === 1 ? "conta vencida" : "contas vencidas"}.
        </p>
      )}

      {aba === "recorrentes" ? (
        !(lista.data ?? []).length ? (
          <EstadoVazio titulo="Nenhuma despesa recorrente" descricao="Cadastre aluguel, internet e salários para virarem contas a pagar todo mês." />
        ) : (
          <Card className="shadow-card">
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Dia</TableHead>
                    <TableHead className="text-right">Valor previsto</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="text-right">
                      <span className="sr-only">Ações</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {((lista.data ?? []) as { id: string; categoria_id: string; descricao: string; valor_previsto: number; dia_vencimento: number; valor_fixo: boolean; ativa: boolean }[]).map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.descricao}</TableCell>
                      <TableCell>{nomeCat[r.categoria_id]}</TableCell>
                      <TableCell>Todo dia {r.dia_vencimento}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatarMoeda(Number(r.valor_previsto))}
                        {!r.valor_fixo && <span className="block text-xs text-muted-foreground">varia</span>}
                      </TableCell>
                      <TableCell>{r.ativa ? "Ativa" : <Badge variant="outline" className="text-muted-foreground">Pausada</Badge>}</TableCell>
                      <TableCell className="text-right">
                        <FormularioRecorrente key={`${r.id}-${r.descricao}-${r.valor_previsto}-${r.ativa}`} categorias={cats} recorrente={{ ...r, valor_previsto: Number(r.valor_previsto) }} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )
      ) : !despesas.length ? (
        <EstadoVazio
          titulo={aba === "pagas" ? "Nenhuma despesa paga neste mês" : "Nenhuma conta a pagar"}
          descricao={aba === "pagas" ? "Lance as despesas do mês para o DRE ficar completo." : "Contas com vencimento aparecem aqui até serem pagas."}
        />
      ) : (
        <Card className="shadow-card">
          <CardContent>
            <Table fixo>
              <TableHeader>
                <TableRow>
                  <CabecalhoOrdenavel coluna="data" rotulo={aba === "pagas" ? "Pago em" : "Vencimento"} {...cab} />
                  <CabecalhoOrdenavel coluna="descricao" rotulo="Descrição" {...cab} />
                  <CabecalhoOrdenavel coluna="categoria" rotulo="Categoria" {...cab} />
                  {aba === "pagas" && <TableHead>Forma</TableHead>}
                  <CabecalhoOrdenavel coluna="valor" rotulo="Valor" inicio="desc" direita {...cab} />
                  <TableHead className="text-right">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {despesas.map((d) => {
                  const vencida = aba === "a_pagar" && (d.vencimento ?? "") < hoje;
                  return (
                    <TableRow key={d.id}>
                      <TableCell className="whitespace-nowrap">
                        {dataCurta(aba === "pagas" ? (d.data_pagamento ?? null) : (d.vencimento ?? null))}
                        {vencida && (
                          <Badge variant="outline" className="ml-2 border-warning/40 bg-warning-bg text-warning">
                            Vencida
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-normal font-medium">
                        {d.descricao}
                        {d.sangria_id && <span className="block text-xs font-normal text-muted-foreground">Saiu do caixa</span>}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {nomeCat[d.categoria_id]}
                        {grupoCat[d.categoria_id] !== "despesa" && (
                          <span className="block text-xs text-muted-foreground">{GRUPOS[grupoCat[d.categoria_id]]?.split(" (")[1]?.replace(")", "")}</span>
                        )}
                      </TableCell>
                      {aba === "pagas" && <TableCell>{d.forma_id ? nomeForma[d.forma_id] : ""}</TableCell>}
                      <TableCell className="text-right tabular-nums">{formatarMoeda(Number(aba === "pagas" ? d.valor_pago : d.valor_previsto))}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {aba === "a_pagar" && (
                            <PagarDespesa id={d.id} descricao={d.descricao} valor={Number(d.valor_previsto)} formas={formas ?? []} hoje={hoje} caixaAberto={Boolean(resumo)} />
                          )}
                          {sessao.papel === "dono" && <CancelarDespesa id={d.id} descricao={d.descricao} />}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              {aba === "pagas" ? (
                <BaixarDespesas
                  nome={`despesas-${mes}.csv`}
                  linhas={despesas.map((d) => [
                    dataCurta(d.data_pagamento ?? null),
                    nomeCat[d.categoria_id] ?? "",
                    d.descricao,
                    d.forma_id ? (nomeForma[d.forma_id] ?? "") : "",
                    Number(d.valor_pago).toFixed(2).replace(".", ","),
                  ])}
                />
              ) : (
                <span />
              )}
              <span className="font-medium">Total {formatarMoeda(total)}</span>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
