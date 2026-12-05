import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { BaixarPlanilha } from "@/components/baixar-planilha";
import { EstadoCarregando, EstadoErro, EstadoVazio, SemPermissao } from "@/components/estados";
import { AlertTriangle, CalendarClock, CheckCircle2, HandCoins } from "lucide-react";
import { CabecalhoOrdenavel } from "@/components/cabecalho-ordenavel";
import { lerOrdem } from "@/lib/ordenacao";
import { Abas } from "@/components/abas";
import { Indicador } from "@/components/indicador";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  FAIXAS,
  SITUACOES,
  dataCurta,
  faixaDoAtraso,
  naSituacao,
  textoAtraso,
  type Faixa,
  type FiadoLinha,
  type RecebimentoFiado,
  type ResumoFiados,
  type Situacao,
} from "@/lib/fiado";
import { formatarData, formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { hojeSP } from "@/lib/painel";
import { formatarTelefone, numeroVenda } from "@/lib/recibos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { ReceberFiado } from "../clientes/componentes";
import { carregarNomesEquipe } from "../estoque/dados";
import { carregarFormas, carregarLojaRecibo, carregarResumoCaixa } from "../pdv/dados";
import { BotaoCobrar, DarBaixa, FiltrosFiado, MudarVencimento, ReceberTudo } from "./componentes";
import { FormularioFiltro } from "@/components/formulario-filtro";

type Busca = Awaited<PageProps<"/fiado">["searchParams"]>;
const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const dataValida = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const num = (v: number) => v.toFixed(2).replace(".", ",");
const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const COLUNAS_FIADO = ["atraso", "valor", "cliente"] as const;

export default function PaginaFiado({ searchParams }: PageProps<"/fiado">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={6} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirLoja();
  const gestao = sessao.papel !== "caixa";
  const busca = await searchParams;
  const aba = primeiro(busca.aba) === "recebidos" ? "recebidos" : "aberto";

  return (
    <>
      <header>
        <h1 className="text-2xl">Fiado</h1>
        <p className="text-sm text-muted-foreground">Quem deve, há quanto tempo, e receber ou cobrar daqui mesmo.</p>
      </header>
      {gestao && (
        <Abas
          rotulo="Fiado"
          itens={[
            { href: "/fiado", rotulo: "Em aberto", ativa: aba === "aberto", icone: HandCoins },
            { href: "/fiado?aba=recebidos", rotulo: "Recebidos", ativa: aba === "recebidos", icone: CheckCircle2 },
          ]}
        />
      )}
      {aba === "recebidos" ? (
        gestao ? (
          <Recebidos busca={busca} />
        ) : (
          <SemPermissao descricao="Os recebimentos são de dono e gerente." link={{ href: "/fiado", texto: "Voltar para o fiado" }} />
        )
      ) : (
        <EmAberto busca={busca} papel={sessao.papel} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Em aberto
// ---------------------------------------------------------------------------
async function EmAberto({ busca, papel }: { busca: Busca; papel: string }) {
  const gestao = papel !== "caixa";
  const hoje = hojeSP();
  const situacao: Situacao = primeiro(busca.situacao) in SITUACOES ? (primeiro(busca.situacao) as Situacao) : "todos";
  const faixa = primeiro(busca.faixa) in FAIXAS ? (primeiro(busca.faixa) as Faixa) : "";
  const q = primeiro(busca.q).trim().slice(0, 100);
  const de = dataValida(primeiro(busca.de)) ? primeiro(busca.de) : "";
  const ate = dataValida(primeiro(busca.ate)) ? primeiro(busca.ate) : "";
  const agrupar = primeiro(busca.agrupar) === "1";
  // Mesmo parâmetro para o seletor "Ordenar por" e para os cabeçalhos da tabela.
  const ordenacao = lerOrdem(busca, COLUNAS_FIADO, { coluna: "atraso", dir: "desc" }, { atraso: "desc", valor: "desc", cliente: "asc" });
  const ordem = ordenacao.coluna;

  const supabase = await criarClienteServidor();
  const [{ data, error }, resumoRpc, formas, { resumo: caixa }, { loja }] = await Promise.all([
    supabase.rpc("lista_fiados"),
    gestao ? supabase.rpc("fiados_resumo") : Promise.resolve({ data: null, error: null }),
    carregarFormas(),
    carregarResumoCaixa(),
    carregarLojaRecibo(),
  ]);

  const filtros = <FiltrosFiado situacao={situacao} faixa={faixa} q={q} de={de} ate={ate} agrupar={agrupar} ordem={ordem} hoje={hoje} />;
  if (error || resumoRpc.error)
    return (
      <>
        {filtros}
        <EstadoErro titulo="Não foi possível carregar o fiado." />
      </>
    );

  const todos = ((data ?? []) as unknown as FiadoLinha[]).map((f) => ({
    ...f,
    valor: Number(f.valor),
    recebido: Number(f.recebido),
    aberto: Number(f.aberto),
    dias: Number(f.dias),
  }));
  const resumo = resumoRpc.data as unknown as ResumoFiados | null;
  const termo = semAcento(q);
  const digitos = q.replace(/\D/g, "");
  const linhas = todos
    .filter((f) => naSituacao(f, situacao))
    .filter((f) => !faixa || faixaDoAtraso(f.dias) === faixa)
    .filter((f) => !termo || semAcento(f.cliente).includes(termo) || (digitos.length >= 4 && (f.telefone ?? "").includes(digitos)))
    .filter((f) => (!de || f.venda_em.slice(0, 10) >= de) && (!ate || f.venda_em.slice(0, 10) <= ate))
    .sort((a, b) => {
      const sinal = ordenacao.dir === "desc" ? -1 : 1;
      return sinal * (ordem === "valor" ? a.aberto - b.aberto : ordem === "cliente" ? a.cliente.localeCompare(b.cliente, "pt-BR") : a.dias - b.dias);
    });
  const cab = { ordem: ordenacao, caminho: "/fiado", busca };

  const formasRecebimento = formas.filter((f) => !["fiado", "credito_loja"].includes(f.tipo));
  const podeReceber = Boolean(caixa);
  const totalFiltrado = linhas.reduce((s, f) => s + f.aberto, 0);
  // Todos os fiados abertos do cliente vão na mensagem de cobrança, mesmo com filtro.
  const porCliente = new Map<string, typeof todos>();
  for (const f of todos) porCliente.set(f.cliente_id, [...(porCliente.get(f.cliente_id) ?? []), f]);

  const acoesLinha = (f: (typeof linhas)[number]) => (
    <div className="flex items-center justify-end gap-1">
      {podeReceber && <ReceberFiado fiado={f.id} aberto={f.aberto} formas={formasRecebimento} />}
      {gestao && <MudarVencimento fiado={f.id} vencimento={f.vencimento} hoje={hoje} />}
      {papel === "dono" && <DarBaixa fiado={f.id} cliente={f.cliente} aberto={f.aberto} />}
    </div>
  );

  return (
    <>
      {resumo && <Totais resumo={resumo} />}
      {filtros}
      {!podeReceber && todos.length > 0 && (
        <p role="status" className="rounded-xl border border-info/20 bg-info-bg px-4 py-3 text-sm">
          Abra o caixa para receber.{" "}
          <Link href="/caixa" className="font-medium underline">
            Ir para o Caixa
          </Link>
        </p>
      )}
      {!todos.length ? (
        <EstadoVazio titulo="Nenhum fiado em aberto." descricao="As vendas no fiado aparecem aqui até serem recebidas." />
      ) : !linhas.length ? (
        <EstadoVazio
          titulo="Nenhum fiado com esses filtros"
          acao={
            <Button asChild variant="outline">
              <Link href="/fiado">Limpar filtros</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {linhas.length} {linhas.length === 1 ? "fiado" : "fiados"}, {formatarMoeda(totalFiltrado)} em aberto.
            </p>
            {gestao && (
              <BaixarPlanilha
                nome={`fiado-${hoje}.csv`}
                cabecalho={["Cliente", "Telefone", "Venda", "Data da venda", "Vencimento", "Valor", "Recebido", "Em aberto", "Dias de atraso", "Cobrado em"]}
                linhas={linhas.map((f) => [
                  f.cliente,
                  formatarTelefone(f.telefone) ?? "",
                  numeroVenda(f.numero),
                  formatarData(f.venda_em),
                  dataCurta(f.vencimento),
                  num(f.valor),
                  num(f.recebido),
                  num(f.aberto),
                  String(Math.max(f.dias, 0)),
                  f.cobrado_em ? formatarData(f.cobrado_em) : "",
                ])}
              />
            )}
          </div>
          <Card className="shadow-card">
            <CardContent>
              {agrupar ? (
                <TabelaAgrupada
                  linhas={linhas}
                  porCliente={porCliente}
                  loja={loja.nome}
                  podeReceber={podeReceber}
                  formas={formasRecebimento}
                  acoesLinha={acoesLinha}
                />
              ) : (
                <Table fixo>
                  <TableHeader>
                    <TableRow>
                      <CabecalhoOrdenavel coluna="cliente" rotulo="Cliente" {...cab} />
                      <TableHead>Venda</TableHead>
                      <CabecalhoOrdenavel coluna="atraso" rotulo="Vencimento" inicio="desc" {...cab} />
                      <TableHead className="text-right">Valor</TableHead>
                      <CabecalhoOrdenavel coluna="valor" rotulo="Em aberto" inicio="desc" direita {...cab} />
                      <TableHead>Cobrança</TableHead>
                      <TableHead className="text-right">
                        <span className="sr-only">Ações</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {linhas.map((f) => (
                      <TableRow key={f.id}>
                        <TableCell className="whitespace-normal">
                          <Link href={`/clientes/${f.cliente_id}`} className="font-medium hover:underline">
                            {f.cliente}
                          </Link>
                          <p className="text-xs text-muted-foreground">{formatarTelefone(f.telefone) || "Sem telefone"}</p>
                        </TableCell>
                        <TableCell>
                          <Link href={`/vendas/${f.venda_id}`} className="font-mono hover:underline">
                            {numeroVenda(f.numero)}
                          </Link>
                          <p className="text-xs text-muted-foreground">{formatarData(f.venda_em)}</p>
                        </TableCell>
                        <TableCell>
                          {dataCurta(f.vencimento)}
                          <Atraso dias={f.dias} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatarMoeda(f.valor)}
                          {f.recebido > 0 && <p className="text-xs text-muted-foreground">recebido {formatarMoeda(f.recebido)}</p>}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{formatarMoeda(f.aberto)}</TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <BotaoCobrar
                              cliente={f.cliente_id}
                              nome={f.cliente}
                              telefone={f.telefone}
                              loja={loja.nome}
                              fiados={porCliente.get(f.cliente_id) ?? [f]}
                            />
                            {f.cobrado_em && <span className="text-xs text-muted-foreground">Cobrado em {formatarData(f.cobrado_em)}</span>}
                          </div>
                        </TableCell>
                        <TableCell>{acoesLinha(f)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={4}>Total</TableCell>
                      <TableCell className="text-right tabular-nums">{formatarMoeda(totalFiltrado)}</TableCell>
                      <TableCell colSpan={2} />
                    </TableRow>
                  </TableFooter>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}

function Atraso({ dias }: { dias: number }) {
  if (dias > 0)
    return (
      <Badge variant="outline" className="mt-1 flex w-fit border-warning/40 bg-warning-bg text-warning">
        {textoAtraso(dias)}
      </Badge>
    );
  return <p className="text-xs text-muted-foreground">{textoAtraso(dias)}</p>;
}

function TabelaAgrupada({
  linhas,
  porCliente,
  loja,
  podeReceber,
  formas,
  acoesLinha,
}: {
  linhas: FiadoLinha[];
  porCliente: Map<string, FiadoLinha[]>;
  loja: string;
  podeReceber: boolean;
  formas: Parameters<typeof ReceberTudo>[0]["formas"];
  acoesLinha: (f: FiadoLinha) => ReactNode;
}) {
  const grupos = new Map<string, FiadoLinha[]>();
  for (const f of linhas) grupos.set(f.cliente_id, [...(grupos.get(f.cliente_id) ?? []), f]);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Cliente e vendas</TableHead>
          <TableHead>Vencimento</TableHead>
          <TableHead className="text-right">Em aberto</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Ações</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      {[...grupos.values()].map((fs) => {
        const c = fs[0];
        const todos = porCliente.get(c.cliente_id) ?? fs;
        const totalCliente = todos.reduce((s, f) => s + f.aberto, 0);
        const ultimaCobranca = todos.map((f) => f.cobrado_em).filter(Boolean).sort().at(-1);
        return (
          <TableBody key={c.cliente_id} className="border-b-2">
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableCell className="whitespace-normal">
                <Link href={`/clientes/${c.cliente_id}`} className="font-medium hover:underline">
                  {c.cliente}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {formatarTelefone(c.telefone) || "Sem telefone"} · {todos.length} {todos.length === 1 ? "fiado" : "fiados"}
                  {ultimaCobranca && ` · cobrado em ${formatarData(ultimaCobranca)}`}
                </p>
              </TableCell>
              <TableCell>
                <span className="text-xs text-muted-foreground">Mais antigo</span>
                <p>{dataCurta(todos.map((f) => f.vencimento).sort()[0])}</p>
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">{formatarMoeda(totalCliente)}</TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-2">
                  <BotaoCobrar cliente={c.cliente_id} nome={c.cliente} telefone={c.telefone} loja={loja} fiados={todos} />
                  {podeReceber && <ReceberTudo cliente={c.cliente_id} nome={c.cliente} aberto={totalCliente} formas={formas} />}
                </div>
              </TableCell>
            </TableRow>
            {fs.map((f) => (
              <TableRow key={f.id}>
                <TableCell className="pl-6">
                  <Link href={`/vendas/${f.venda_id}`} className="font-mono hover:underline">
                    {numeroVenda(f.numero)}
                  </Link>
                  <span className="ml-2 text-xs text-muted-foreground">{formatarData(f.venda_em)}</span>
                </TableCell>
                <TableCell>
                  {dataCurta(f.vencimento)}
                  <Atraso dias={f.dias} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatarMoeda(f.aberto)}</TableCell>
                <TableCell>{acoesLinha(f)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        );
      })}
    </Table>
  );
}

// Totais do topo e a barra por faixa de atraso (dono e gerente).
// A barra usa um tom só, do claro (a vencer) ao escuro (mais atrasado); cada faixa tem rótulo e valor.
const TONS: Record<Faixa, string> = {
  a_vencer: "bg-primary/20",
  d1_30: "bg-primary/40",
  d31_60: "bg-primary/60",
  d61_90: "bg-primary/80",
  d90: "bg-primary",
};

function Totais({ resumo }: { resumo: ResumoFiados }) {
  const r = {
    a_receber: Number(resumo.a_receber),
    vencido: Number(resumo.vencido),
    vence_7: Number(resumo.vence_7),
    recebido_mes: Number(resumo.recebido_mes),
  };
  const faixas = (Object.keys(FAIXAS) as Faixa[]).map((k) => ({ k, valor: Number(resumo.faixas[k]) }));
  const cartoes = [
    { rotulo: "A receber", valor: r.a_receber, nota: `${resumo.fiados} ${Number(resumo.fiados) === 1 ? "fiado" : "fiados"}`, href: "/fiado", icone: HandCoins },
    {
      rotulo: "Vencido",
      valor: r.vencido,
      nota: `${resumo.clientes_vencidos} ${Number(resumo.clientes_vencidos) === 1 ? "cliente" : "clientes"}`,
      href: "/fiado?situacao=vencidos",
      alerta: r.vencido > 0,
      icone: AlertTriangle,
    },
    { rotulo: "Vence em 7 dias", valor: r.vence_7, nota: `${resumo.vence_7_qtd} ${Number(resumo.vence_7_qtd) === 1 ? "fiado" : "fiados"}`, href: "/fiado?situacao=semana", icone: CalendarClock },
    { rotulo: "Recebido no mês", valor: r.recebido_mes, nota: "entra no DRE do mês", href: "/fiado?aba=recebidos", icone: CheckCircle2 },
  ];
  return (
    <section aria-label="Totais do fiado" className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cartoes.map((c) => (
          <Indicador key={c.rotulo} rotulo={c.rotulo} valor={formatarMoeda(c.valor)} nota={c.nota} href={c.href} alerta={c.alerta} icone={c.icone} />
        ))}
      </dl>
      {r.a_receber > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Em aberto por tempo de atraso</p>
          <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-[4px]" aria-hidden>
            {faixas
              .filter((f) => f.valor > 0)
              .map((f) => (
                <Link
                  key={f.k}
                  href={`/fiado?faixa=${f.k}`}
                  title={`${FAIXAS[f.k]}: ${formatarMoeda(f.valor)}`}
                  className={`${TONS[f.k]} h-full`}
                  style={{ width: `${(f.valor / r.a_receber) * 100}%` }}
                  tabIndex={-1}
                />
              ))}
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {faixas.map((f) => (
              <li key={f.k}>
                <Link href={`/fiado?faixa=${f.k}`} className="inline-flex items-center gap-1.5 hover:underline">
                  <span className={`${TONS[f.k]} inline-block size-2.5 rounded-[2px]`} aria-hidden />
                  <span className="text-muted-foreground">{FAIXAS[f.k]}</span>
                  <span className="tabular-nums">{formatarMoeda(f.valor)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Recebidos
// ---------------------------------------------------------------------------
async function Recebidos({ busca }: { busca: Busca }) {
  const hoje = hojeSP();
  const inicioMes = `${hoje.slice(0, 7)}-01`;
  const deBruto = primeiro(busca.de);
  const ateBruto = primeiro(busca.ate);
  const valido = dataValida(deBruto) && dataValida(ateBruto) && deBruto <= ateBruto && ateBruto <= hoje;
  const de = valido ? deBruto : inicioMes;
  const ate = valido ? ateBruto : hoje;
  const supabase = await criarClienteServidor();
  const [{ data, error }, nomes] = await Promise.all([supabase.rpc("fiados_recebidos", { p_ini: de, p_fim: ate }), carregarNomesEquipe()]);

  const filtro = (
    <FormularioFiltro action="/fiado" cartao>
      <input type="hidden" name="aba" value="recebidos" />
      <div className="space-y-1.5">
        <Label htmlFor="rec-de">De</Label>
        <Input id="rec-de" name="de" type="date" defaultValue={de} max={hoje} className="h-9 w-40" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="rec-ate">Até</Label>
        <Input id="rec-ate" name="ate" type="date" defaultValue={ate} max={hoje} className="h-9 w-40" />
      </div>
      <Button type="submit" variant="outline" className="h-9">
        Filtrar
      </Button>
    </FormularioFiltro>
  );
  const aviso = (deBruto || ateBruto) && !valido && (
    <p role="alert" className="text-sm text-destructive">
      Datas inválidas: o início vem antes do fim, e nenhuma pode ser depois de hoje. Mostrando o mês atual.
    </p>
  );
  if (error)
    return (
      <>
        {filtro}
        <EstadoErro titulo="Não foi possível carregar os recebimentos." />
      </>
    );
  const linhas = ((data ?? []) as unknown as RecebimentoFiado[]).map((r) => ({ ...r, valor: Number(r.valor) }));
  const total = linhas.reduce((s, r) => s + r.valor, 0);
  const periodo = de === ate ? dataCurta(de) : `${dataCurta(de)} a ${dataCurta(ate)}`;
  return (
    <>
      {filtro}
      {aviso}
      {!linhas.length ? (
        <EstadoVazio titulo="Nenhum recebimento de fiado neste período" descricao={`Período: ${periodo}.`} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {periodo}: {linhas.length} {linhas.length === 1 ? "recebimento" : "recebimentos"}, {formatarMoeda(total)}.
            </p>
            <BaixarPlanilha
              nome={`fiado-recebidos-${de}-a-${ate}.csv`}
              cabecalho={["Quando", "Cliente", "Venda", "Forma", "Valor", "Recebido por"]}
              linhas={linhas.map((r) => [
                formatarDataHora(r.quando),
                r.cliente,
                numeroVenda(r.numero),
                r.forma,
                num(r.valor),
                r.quem ? (nomes[r.quem] ?? "") : "",
              ])}
            />
          </div>
          <Card className="shadow-card">
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Quando</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Venda</TableHead>
                    <TableHead>Forma</TableHead>
                    <TableHead>Recebido por</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linhas.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{formatarDataHora(r.quando)}</TableCell>
                      <TableCell>
                        <Link href={`/clientes/${r.cliente_id}`} className="hover:underline">
                          {r.cliente}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Link href={`/vendas/${r.venda_id}`} className="font-mono hover:underline">
                          {numeroVenda(r.numero)}
                        </Link>
                      </TableCell>
                      <TableCell>{r.forma}</TableCell>
                      <TableCell>{r.quem ? (nomes[r.quem] ?? "—") : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatarMoeda(r.valor)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={5}>Total</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarMoeda(total)}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}

