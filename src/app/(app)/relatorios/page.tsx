import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio, SemPermissao } from "@/components/estados";
import { Exportar, type PlanilhaExportar } from "@/components/relatorios/exportar";
import { GraficoBarras, Numeros, type BarraGrafico } from "@/components/relatorios/grafico-barras";
import { TabelaRelatorio, type ColunaRelatorio, type LinhaRelatorio } from "@/components/relatorios/tabela-relatorio";
import { GENEROS, TIPOS } from "@/lib/catalogo";
import { formatarData, formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { formatarPct, hojeSP, somarDias, variacaoPct } from "@/lib/painel";
import {
  FAIXAS_SEM_SAIDA,
  agruparPorProduto,
  aplicarABC,
  cobertura,
  margemDe,
  markupDe,
  normalizarSemSaida,
  normalizarVendas,
  periodoAnterior,
  formatarValor,
  type ComprasJuntas,
  type LinhaSemSaida,
  type ProdutoVenda,
} from "@/lib/relatorios";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarLojaRecibo } from "../pdv/dados";
import { carregarMarcas } from "../produtos/dados";
import { FiltrosRelatorio, PERIODOS, type ValoresFiltro } from "./componentes";

type Busca = Awaited<PageProps<"/relatorios">["searchParams"]>;

const VENDAS = {
  vendidos: "Mais vendidos",
  menos: "Menos vendidos",
  sem_saida: "Sem saída",
  margem: "Maior margem",
  markup: "Maior markup",
  juntos: "Comprados juntos",
} as const;
type Aba = keyof typeof VENDAS;
// Endereços antigos continuam funcionando.
const ANTIGAS: Record<string, Aba> = { ranking: "vendidos", parados: "sem_saida" };

const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const dataValida = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const dataCurta = (iso: string) => formatarData(`${iso}T12:00:00Z`);
const pct = (v: number | null) => formatarValor(v, "pct");
const nomeProduto = (p: { produto: string; marca: string | null }) => [p.marca, p.produto].filter(Boolean).join(" · ");

export default function PaginaRelatorios({ searchParams }: PageProps<"/relatorios">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6 print:max-w-none print:space-y-4">
      {/* Impressão em A4 (PDF): aqui a página inteira aparece, ao contrário do recibo de 80 mm do PDV. */}
      <style>{`@media print { @page { size: A4; margin: 12mm; } body * { visibility: visible !important; } .recibo-impressao { display: none !important; } }`}</style>
      <Suspense fallback={<EstadoCarregando linhas={6} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// Período escolhido: datas inclusivas, no fuso da loja.
function resolverPeriodo(busca: Busca, hoje: string, padrao: string) {
  const escolhido = primeiro(busca.periodo) in PERIODOS ? primeiro(busca.periodo) : padrao;
  const inicioMes = `${hoje.slice(0, 7)}-01`;
  switch (escolhido) {
    case "hoje":
      return { periodo: escolhido, de: hoje, ate: hoje };
    case "7d":
      return { periodo: escolhido, de: somarDias(hoje, -6), ate: hoje };
    case "30d":
      return { periodo: escolhido, de: somarDias(hoje, -29), ate: hoje };
    case "90d":
      return { periodo: escolhido, de: somarDias(hoje, -89), ate: hoje };
    case "mes_anterior": {
      const fim = somarDias(inicioMes, -1);
      return { periodo: escolhido, de: `${fim.slice(0, 7)}-01`, ate: fim };
    }
    case "datas": {
      const de = primeiro(busca.de);
      const ate = primeiro(busca.ate);
      if (dataValida(de) && dataValida(ate) && de <= ate && ate <= hoje && Date.parse(ate) - Date.parse(de) <= 800 * 86400000)
        return { periodo: escolhido, de, ate };
      return { periodo: "mes", de: inicioMes, ate: hoje, invalido: true };
    }
    default:
      return { periodo: "mes", de: inicioMes, ate: hoje };
  }
}

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa")
    return <SemPermissao descricao="Os relatórios são de dono e gerente." link={{ href: "/inicio", texto: "Voltar para o início" }} />;
  const busca = await searchParams;
  const pedida = primeiro(busca.aba);
  const aba: Aba = pedida in VENDAS ? (pedida as Aba) : (ANTIGAS[pedida] ?? "vendidos");
  const hoje = hojeSP();
  const p = resolverPeriodo(busca, hoje, aba === "juntos" ? "90d" : "mes");
  const tipo = primeiro(busca.tipo) in TIPOS || primeiro(busca.tipo) === "kit" ? primeiro(busca.tipo) : "";
  const marca = /^[0-9a-f-]{36}$/i.test(primeiro(busca.marca)) ? primeiro(busca.marca) : "";
  const genero = primeiro(busca.genero) in GENEROS ? primeiro(busca.genero) : "";
  const [{ marcas }, { loja }] = await Promise.all([carregarMarcas(), carregarLojaRecibo()]);

  const ctx: Contexto = {
    aba,
    busca,
    hoje,
    p,
    filtros: { tipo, marca, genero },
    marcas: marcas.map((m) => ({ id: m.id, nome: m.nome })),
    loja: loja.nome,
    textoFiltros: [
      tipo ? `Tipo: ${tipo === "kit" ? "Kit" : TIPOS[tipo as keyof typeof TIPOS]}` : null,
      marca ? `Marca: ${marcas.find((m) => m.id === marca)?.nome ?? ""}` : null,
      genero ? `Gênero: ${GENEROS[genero as keyof typeof GENEROS]}` : null,
    ].filter(Boolean) as string[],
  };

  return (
    <>
      <header className="print:hidden">
        <h1 className="text-2xl">Relatórios</h1>
        <p className="text-sm text-muted-foreground">O que vende, o que não sai, onde está o lucro e o que sai junto.</p>
      </header>
      <nav aria-label="Relatórios" className="space-y-2 print:hidden">
        <div className="flex flex-wrap items-center gap-1 border-b">
          <span className="mr-2 text-xs font-medium text-muted-foreground uppercase">Vendas</span>
          {(Object.keys(VENDAS) as Aba[]).map((a) => (
            <Link
              key={a}
              href={`/relatorios?aba=${a}`}
              aria-current={a === aba ? "page" : undefined}
              className={
                a === aba
                  ? "-mb-px border-b-2 border-primary px-3 py-2 text-sm font-medium"
                  : "-mb-px border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
              }
            >
              {VENDAS[a]}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-2 text-xs font-medium text-muted-foreground uppercase">Estoque</span>
          <Link href="/estoque/reposicao" className="px-3 py-1 text-sm text-muted-foreground hover:text-foreground">
            Reposição
          </Link>
        </div>
      </nav>
      {aba === "sem_saida" ? (
        <SemSaida ctx={ctx} />
      ) : aba === "juntos" ? (
        <Juntos ctx={ctx} />
      ) : aba === "margem" || aba === "markup" ? (
        <Margem ctx={ctx} />
      ) : (
        <Vendidos ctx={ctx} />
      )}
    </>
  );
}

type Contexto = {
  aba: Aba;
  busca: Busca;
  hoje: string;
  p: { periodo: string; de: string; ate: string; invalido?: boolean };
  filtros: { tipo: string; marca: string; genero: string };
  marcas: { id: string; nome: string }[];
  loja: string;
  textoFiltros: string[];
};

const textoPeriodo = (de: string, ate: string) => (de === ate ? dataCurta(de) : `${dataCurta(de)} a ${dataCurta(ate)}`);
const valoresFiltro = (ctx: Contexto, extra: Partial<ValoresFiltro> = {}): ValoresFiltro => ({
  aba: ctx.aba,
  periodo: ctx.p.periodo,
  de: ctx.p.de,
  ate: ctx.p.ate,
  ...ctx.filtros,
  ...extra,
});

// Cabeçalho que só aparece na impressão (PDF) e as linhas de topo do Excel.
function topo(ctx: Contexto, relatorio: string, periodo: string | null, extras: string[] = []) {
  return [
    `${relatorio} · ${ctx.loja}`,
    periodo ? `Período: ${periodo}` : null,
    [...ctx.textoFiltros, ...extras].length ? `Filtros: ${[...ctx.textoFiltros, ...extras].join(", ")}` : null,
    `Gerado em ${formatarDataHora(new Date())}`,
  ].filter(Boolean) as string[];
}

function CabecalhoImpressao({ linhas }: { linhas: string[] }) {
  return (
    <div className="hidden border-b pb-2 print:block">
      <p className="font-heading text-lg font-semibold">{linhas[0]}</p>
      {linhas.slice(1).map((l) => (
        <p key={l} className="text-xs text-muted-foreground">
          {l}
        </p>
      ))}
    </div>
  );
}

function AvisoDatas({ p }: { p: Contexto["p"] }) {
  if (!p.invalido) return null;
  return (
    <p role="alert" className="text-sm text-destructive print:hidden">
      Datas inválidas: o início vem antes do fim, nenhuma pode ser depois de hoje e o período vai até 800 dias. Mostrando o mês atual.
    </p>
  );
}

function Barra({ esquerda, exportar }: { esquerda: ReactNode; exportar: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-muted-foreground">{esquerda}</p>
      {exportar}
    </div>
  );
}

const nomeArquivo = (rel: string, de?: string, ate?: string) =>
  [rel.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, "-"), de, ate && ate !== de ? `a-${ate}` : null].filter(Boolean).join("-");

async function carregarVendas(ctx: Contexto, de: string, ate: string) {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("relatorio_vendas", { p_inicio: de, p_fim: ate, p: ctx.filtros });
  return { linhas: normalizarVendas(data), erro: Boolean(error) };
}

function filtrosSelecionados(ctx: Contexto, extras: ReturnType<typeof extrasDe>, produtoNome?: string | null) {
  return (
    <FiltrosRelatorio
      valores={valoresFiltro(ctx, Object.fromEntries(extras.map((e) => [e.chave, e.valor])))}
      marcas={ctx.marcas}
      hoje={ctx.hoje}
      usaPeriodo={ctx.aba !== "sem_saida"}
      extras={extras.map((e) => ({ chave: e.chave, rotulo: e.rotulo, opcoes: e.opcoes, todos: e.todos }))}
      produtoNome={produtoNome}
    />
  );
}

type Extra = { chave: "ordem" | "classe" | "metrica" | "sentido" | "dias"; rotulo: string; opcoes: Record<string, string>; todos?: string; valor: string };
function extrasDe(lista: Extra[]) {
  return lista;
}

// ---------------------------------------------------------------------------
// 1 e 2. Mais vendidos e Menos vendidos
// ---------------------------------------------------------------------------
async function Vendidos({ ctx }: { ctx: Contexto }) {
  const { p, busca } = ctx;
  const menos = ctx.aba === "menos";
  const ordem = primeiro(busca.ordem) === "quantidade" ? "quantidade" : menos ? "quantidade" : "valor";
  const classe = ["A", "B", "C"].includes(primeiro(busca.classe)) ? primeiro(busca.classe) : "";
  const anteriorPeriodo = periodoAnterior(p.de, p.ate);
  const supabase = await criarClienteServidor();
  const [atual, anterior, { count: vendas }] = await Promise.all([
    carregarVendas(ctx, p.de, p.ate),
    menos ? Promise.resolve({ linhas: [], erro: false }) : carregarVendas(ctx, anteriorPeriodo.de, anteriorPeriodo.ate),
    supabase
      .from("vendas")
      .select("id", { count: "exact", head: true })
      .eq("estado", "concluida")
      .gte("criada_em", new Date(`${p.de}T00:00:00-03:00`).toISOString())
      .lt("criada_em", new Date(`${somarDias(p.ate, 1)}T00:00:00-03:00`).toISOString()),
  ]);

  const extras = extrasDe(
    menos
      ? []
      : [
          { chave: "ordem", rotulo: "Ordenar por", opcoes: { valor: "Valor", quantidade: "Quantidade" }, valor: ordem },
          { chave: "classe", rotulo: "Curva ABC", opcoes: { A: "Só classe A", B: "Só classe B", C: "Só classe C" }, todos: "Todas", valor: classe || "todos" },
        ],
  );
  const filtros = filtrosSelecionados(ctx, extras);
  if (atual.erro || anterior.erro)
    return (
      <>
        {filtros}
        <EstadoErro titulo="Não foi possível montar o relatório." />
      </>
    );

  const periodoTxt = textoPeriodo(p.de, p.ate);
  const titulo = VENDAS[ctx.aba];
  const anteriores = new Map(agruparPorProduto(anterior.linhas).map((x) => [x.produto_id, x]));
  let produtos = aplicarABC(agruparPorProduto(atual.linhas)).map((x) => ({
    ...x,
    anterior: anteriores.has(x.produto_id) ? { quantidade: anteriores.get(x.produto_id)!.quantidade, valor: anteriores.get(x.produto_id)!.valor } : null,
  }));
  const total = produtos.reduce((s, x) => s + x.valor, 0);
  const unidades = produtos.reduce((s, x) => s + x.quantidade, 0);
  const totalAnterior = [...anteriores.values()].reduce((s, x) => s + x.valor, 0);
  const dias = Math.round((Date.parse(p.ate) - Date.parse(p.de)) / 86400000) + 1;

  if (menos) produtos = produtos.filter((x) => x.quantidade > 0).sort((a, b) => a.quantidade - b.quantidade || a.valor - b.valor);
  else {
    if (classe) produtos = produtos.filter((x) => x.classe === classe);
    produtos.sort((a, b) => (ordem === "quantidade" ? b.quantidade - a.quantidade || b.valor - a.valor : b.valor - a.valor));
  }

  const linhasTopo = topo(ctx, titulo, periodoTxt, classe ? [`Classe ${classe}`] : []);
  const participacao = (v: number) => (total > 0 ? (v / total) * 100 : null);

  const colunas: ColunaRelatorio[] = menos
    ? [
        { chave: "produto", rotulo: "Produto", tipo: "texto" },
        { chave: "quantidade", rotulo: "Unidades", tipo: "inteiro" },
        { chave: "valor", rotulo: "Valor vendido", tipo: "moeda" },
        { chave: "saldo", rotulo: "Saldo hoje", tipo: "inteiro" },
        { chave: "cobertura", rotulo: "Dura (dias)", tipo: "inteiro", dica: "Quantos dias o saldo dura na venda média do período" },
      ]
    : [
        { chave: "produto", rotulo: "Produto", tipo: "texto" },
        { chave: "quantidade", rotulo: "Unidades", tipo: "inteiro" },
        { chave: "valor", rotulo: "Valor vendido", tipo: "moeda" },
        { chave: "participacao", rotulo: "Participação", tipo: "pct" },
        { chave: "classe", rotulo: "ABC", tipo: "texto", dica: "A: 80% do faturamento; B: os 15% seguintes; C: o resto" },
        { chave: "devolvidas", rotulo: "Devolvidas", tipo: "inteiro" },
        { chave: "variacao", rotulo: "Contra o período anterior", tipo: "pct" },
      ];

  const celulasDe = (x: ProdutoVenda | ProdutoVenda["tamanhos"][number], ehProduto: boolean) => ({
    produto: ehProduto ? nomeProduto(x as ProdutoVenda) : (x as ProdutoVenda["tamanhos"][number]).variacao || "Único",
    quantidade: x.quantidade,
    valor: x.valor,
    participacao: participacao(x.valor),
    classe: ehProduto ? ((x as ProdutoVenda).classe ?? null) : null,
    devolvidas: x.devolvidas,
    variacao: ehProduto && (x as ProdutoVenda).anterior ? variacaoPct(x.valor, (x as ProdutoVenda).anterior!.valor) : null,
    saldo: x.saldo,
    cobertura: cobertura(x.saldo, x.quantidade, dias),
  });

  const linhas: LinhaRelatorio[] = produtos.map((x) => ({
    id: x.produto_id,
    link: `/produtos/${x.produto_id}`,
    celulas: celulasDe(x, true),
    filhos: x.tamanhos.map((t) => ({ id: t.variacao_id, celulas: celulasDe(t, false) })),
  }));

  const grafico: BarraGrafico[] = produtos.slice(0, 10).map((x) => {
    const v = ordem === "quantidade" ? x.quantidade : x.valor;
    const fmt = (n: number) => (ordem === "quantidade" ? `${n} un.` : formatarMoeda(n));
    const ant = x.anterior ? (ordem === "quantidade" ? x.anterior.quantidade : x.anterior.valor) : 0;
    return {
      rotulo: nomeProduto(x),
      valor: v,
      texto: fmt(v),
      comparacao: menos ? undefined : ant,
      textoComparacao: menos ? undefined : `antes: ${fmt(ant)}`,
    };
  });

  const planilhas: PlanilhaExportar[] = [{ nome: titulo, colunas, linhas }];
  const vt = variacaoPct(total, totalAnterior);

  return (
    <>
      {filtros}
      <AvisoDatas p={p} />
      <CabecalhoImpressao linhas={linhasTopo} />
      {!produtos.length ? (
        <EstadoVazio titulo="Nenhuma venda neste período" descricao={`Período: ${periodoTxt}.`} />
      ) : (
        <>
          <Numeros
            itens={
              menos
                ? [
                    { rotulo: "Produtos vendidos", valor: String(produtos.length) },
                    { rotulo: "Venderam até 2 unidades", valor: String(produtos.filter((x) => x.quantidade <= 2).length) },
                    { rotulo: "Saldo desses produtos", valor: `${produtos.reduce((s, x) => s + Math.max(x.saldo, 0), 0)} un.` },
                  ]
                : [
                    { rotulo: "Valor vendido", valor: formatarMoeda(total), nota: vt === null ? "sem base no período anterior" : `${vt > 0 ? "+" : ""}${formatarPct(vt)} contra o anterior` },
                    { rotulo: "Unidades", valor: unidades.toLocaleString("pt-BR") },
                    { rotulo: "Ticket médio", valor: vendas ? formatarMoeda(total / vendas) : "—", nota: `${vendas ?? 0} vendas` },
                    { rotulo: "Produtos vendidos", valor: String(produtos.length) },
                  ]
            }
          />
          <GraficoBarras
            titulo={menos ? "Os 10 que menos venderam (unidades)" : `Os 10 que mais venderam (${ordem === "quantidade" ? "unidades" : "valor"})`}
            barras={grafico}
            legenda={menos ? undefined : { principal: textoPeriodo(p.de, p.ate), comparacao: textoPeriodo(anteriorPeriodo.de, anteriorPeriodo.ate) }}
          />
          <Barra
            esquerda={`${periodoTxt}: ${produtos.length} ${produtos.length === 1 ? "produto" : "produtos"}.`}
            exportar={<Exportar arquivo={nomeArquivo(titulo, p.de, p.ate)} cabecalho={linhasTopo} planilhas={planilhas} />}
          />
          <div className="rounded-lg border bg-card p-2 print:border-0 print:p-0">
            <TabelaRelatorio
              colunas={colunas}
              linhas={linhas}
              ordemInicial={menos ? { chave: "quantidade", sentido: "asc" } : { chave: ordem, sentido: "desc" }}
              rodape={menos ? undefined : { quantidade: unidades, valor: total, participacao: 100 }}
            />
          </div>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// 3. Sem saída
// ---------------------------------------------------------------------------
async function SemSaida({ ctx }: { ctx: Contexto }) {
  const dias = ["30", "60", "90"].includes(primeiro(ctx.busca.dias)) ? Number(primeiro(ctx.busca.dias)) : 30;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("relatorio_sem_saida", { p_dias: dias, p: ctx.filtros });
  const filtros = filtrosSelecionados(
    ctx,
    extrasDe([{ chave: "dias", rotulo: "Sem venda há", opcoes: { "30": "30 dias", "60": "60 dias", "90": "90 dias" }, valor: String(dias) }]),
  );
  if (error)
    return (
      <>
        {filtros}
        <EstadoErro titulo="Não foi possível montar o relatório." />
      </>
    );

  const linhas = normalizarSemSaida(data);
  const titulo = "Sem saída";
  const linhasTopo = topo(ctx, titulo, null, [`sem venda há ${dias} dias ou mais`]);
  const porProduto = new Map<string, LinhaSemSaida[]>();
  for (const l of linhas) porProduto.set(l.produto_id, [...(porProduto.get(l.produto_id) ?? []), l]);
  const valorTotal = linhas.reduce((s, l) => s + (l.valor ?? 0), 0);
  const unidades = linhas.reduce((s, l) => s + l.saldo, 0);
  const semCusto = linhas.filter((l) => l.custo === null).length;

  const faixas = FAIXAS_SEM_SAIDA.map((f, i) => {
    const de = i === 0 ? 0 : FAIXAS_SEM_SAIDA[i - 1].ate;
    const valor = linhas.filter((l) => l.dias_sem_venda > de && l.dias_sem_venda <= f.ate).reduce((s, l) => s + (l.valor ?? 0), 0);
    return { rotulo: f.rotulo, valor, texto: formatarMoeda(valor) };
  });

  const colunas: ColunaRelatorio[] = [
    { chave: "produto", rotulo: "Produto", tipo: "texto" },
    { chave: "saldo", rotulo: "Saldo", tipo: "inteiro" },
    { chave: "valor", rotulo: "Valor ao custo", tipo: "moeda" },
    { chave: "dias", rotulo: "Dias sem venda", tipo: "inteiro" },
    { chave: "ultima_venda", rotulo: "Última venda", tipo: "data" },
    { chave: "ultima_entrada", rotulo: "Última entrada", tipo: "data" },
  ];
  const celulas = (l: LinhaSemSaida | null, grupo: LinhaSemSaida[], ehProduto: boolean) => {
    const base = l ?? grupo[0];
    const vendas = grupo.map((g) => g.ultima_venda).filter(Boolean) as string[];
    const entradas = grupo.map((g) => g.ultima_entrada).filter(Boolean) as string[];
    return {
      produto: ehProduto ? nomeProduto(base) : base.variacao || "Único",
      saldo: grupo.reduce((s, g) => s + g.saldo, 0),
      valor: grupo.some((g) => g.valor !== null) ? grupo.reduce((s, g) => s + (g.valor ?? 0), 0) : null,
      dias: Math.max(...grupo.map((g) => g.dias_sem_venda)),
      ultima_venda: vendas.length ? vendas.sort().at(-1)! : "Nunca vendeu",
      ultima_entrada: entradas.length ? entradas.sort().at(-1)! : null,
    };
  };
  const tabela: LinhaRelatorio[] = [...porProduto.values()].map((g) => ({
    id: g[0].produto_id,
    link: `/produtos/${g[0].produto_id}`,
    marcada: g.some((x) => x.custo === null) ? "sem custo" : undefined,
    celulas: celulas(null, g, true),
    filhos: g.map((t) => ({ id: t.variacao_id, celulas: celulas(t, [t], false) })),
  }));

  return (
    <>
      {filtros}
      <CabecalhoImpressao linhas={linhasTopo} />
      {!linhas.length ? (
        <EstadoVazio titulo="Nenhum produto sem saída" descricao={`Tudo o que tem saldo vendeu nos últimos ${dias} dias.`} />
      ) : (
        <>
          <Numeros
            itens={[
              { rotulo: "Produtos sem saída", valor: String(porProduto.size) },
              { rotulo: "Unidades paradas", valor: unidades.toLocaleString("pt-BR") },
              { rotulo: "Valor parado ao custo", valor: formatarMoeda(valorTotal), alerta: valorTotal > 0, nota: semCusto ? `${semCusto} sem custo, fora do valor` : undefined },
            ]}
          />
          <GraficoBarras titulo="Valor parado por tempo sem venda" barras={faixas} />
          <Barra
            esquerda={`Sem venda há ${dias} dias ou mais. Só entra o que já tinha estoque antes disso.`}
            exportar={<Exportar arquivo={nomeArquivo(titulo, ctx.hoje)} cabecalho={linhasTopo} planilhas={[{ nome: titulo, colunas, linhas: tabela }]} />}
          />
          <div className="rounded-lg border bg-card p-2 print:border-0 print:p-0">
            <TabelaRelatorio colunas={colunas} linhas={tabela} ordemInicial={{ chave: "valor", sentido: "desc" }} rodape={{ saldo: unidades, valor: valorTotal }} />
          </div>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// 4 e 5. Maior margem e Maior markup
// ---------------------------------------------------------------------------
async function Margem({ ctx }: { ctx: Contexto }) {
  const { p, busca } = ctx;
  const metrica = ctx.aba === "markup" ? "markup" : "margem";
  const sentido = primeiro(busca.sentido) === "menor" ? "menor" : "maior";
  const anteriorPeriodo = periodoAnterior(p.de, p.ate);
  const [atual, anterior] = await Promise.all([carregarVendas(ctx, p.de, p.ate), carregarVendas(ctx, anteriorPeriodo.de, anteriorPeriodo.ate)]);
  const filtros = filtrosSelecionados(
    ctx,
    extrasDe([{ chave: "sentido", rotulo: "Mostrar", opcoes: { maior: `Maior ${metrica}`, menor: `Menor ${metrica}` }, valor: sentido }]),
  );
  if (atual.erro || anterior.erro)
    return (
      <>
        {filtros}
        <EstadoErro titulo="Não foi possível montar o relatório." />
      </>
    );

  const titulo = `${sentido === "maior" ? "Maior" : "Menor"} ${metrica}`;
  const periodoTxt = textoPeriodo(p.de, p.ate);
  const linhasTopo = topo(ctx, titulo, periodoTxt);
  const todos = agruparPorProduto(atual.linhas);
  const produtos = todos.filter((x) => x.valor_com_custo > 0);
  const semCusto = todos.filter((x) => x.quantidade_sem_custo > 0);
  const soma = (l: ProdutoVenda[]) => ({
    valor_com_custo: l.reduce((s, x) => s + x.valor_com_custo, 0),
    custo: l.reduce((s, x) => s + x.custo, 0),
  });
  const tot = soma(produtos);
  const totAnt = soma(agruparPorProduto(anterior.linhas).filter((x) => x.valor_com_custo > 0));
  const valorMetrica = (x: { valor_com_custo: number; custo: number }) => (metrica === "markup" ? markupDe(x) : margemDe(x));
  const ordenados = [...produtos].sort((a, b) => ((valorMetrica(b) ?? -1e9) - (valorMetrica(a) ?? -1e9)) * (sentido === "maior" ? 1 : -1));

  const colunas: ColunaRelatorio[] = [
    { chave: "produto", rotulo: "Produto", tipo: "texto" },
    { chave: "quantidade", rotulo: "Unidades", tipo: "inteiro" },
    { chave: "valor", rotulo: "Vendido (com custo)", tipo: "moeda" },
    { chave: "custo", rotulo: "Custo", tipo: "moeda" },
    { chave: "lucro", rotulo: "Lucro bruto", tipo: "moeda" },
    { chave: "margem", rotulo: "Margem", tipo: "pct", dica: "Lucro ÷ preço: quanto do preço é lucro" },
    { chave: "markup", rotulo: "Markup", tipo: "pct", dica: "Lucro ÷ custo: quanto foi somado ao custo" },
  ];
  const celulas = (x: { produto?: string; variacao?: string; marca: string | null; quantidade: number; quantidade_sem_custo: number; valor_com_custo: number; custo: number }, nome: string) => ({
    produto: nome,
    quantidade: x.quantidade - x.quantidade_sem_custo,
    valor: x.valor_com_custo,
    custo: x.custo,
    lucro: x.valor_com_custo - x.custo,
    margem: margemDe(x),
    markup: markupDe(x),
  });
  const linhas: LinhaRelatorio[] = ordenados.map((x) => ({
    id: x.produto_id,
    link: `/produtos/${x.produto_id}`,
    celulas: celulas(x, nomeProduto(x)),
    filhos: x.tamanhos.filter((t) => t.valor_com_custo > 0).map((t) => ({ id: t.variacao_id, celulas: celulas(t, t.variacao || "Único") })),
  }));
  const grafico: BarraGrafico[] = ordenados.slice(0, 10).map((x) => ({
    rotulo: nomeProduto(x),
    valor: Math.max(valorMetrica(x) ?? 0, 0),
    texto: pct(valorMetrica(x)),
    detalhe: `lucro ${formatarMoeda(x.valor_com_custo - x.custo)}`,
  }));
  const margemAtual = margemDe(tot);
  const margemAnt = margemDe(totAnt);

  return (
    <>
      {filtros}
      <AvisoDatas p={p} />
      <CabecalhoImpressao linhas={linhasTopo} />
      <p className="text-xs text-muted-foreground print:hidden">
        Margem é quanto do preço é lucro (lucro ÷ preço). Markup é quanto foi somado ao custo (lucro ÷ custo). Custo de R$ 40 vendido a R$ 100: margem
        de 60% e markup de 150%.
      </p>
      {!produtos.length && !semCusto.length ? (
        <EstadoVazio titulo="Nenhuma venda neste período" descricao={`Período: ${periodoTxt}.`} />
      ) : (
        <>
          <Numeros
            itens={[
              { rotulo: "Lucro bruto", valor: formatarMoeda(tot.valor_com_custo - tot.custo) },
              {
                rotulo: "Margem média",
                valor: pct(margemAtual),
                nota: margemAtual !== null && margemAnt !== null ? `antes: ${pct(margemAnt)}` : undefined,
              },
              { rotulo: "Markup médio", valor: pct(markupDe(tot)), nota: markupDe(totAnt) !== null ? `antes: ${pct(markupDe(totAnt))}` : undefined },
              { rotulo: "Produtos sem custo", valor: String(semCusto.length), alerta: semCusto.length > 0, nota: semCusto.length ? "fora das contas" : undefined },
            ]}
          />
          {semCusto.length > 0 && (
            <div role="status" className="space-y-1 rounded-md bg-warning-bg px-3 py-2 text-sm print:hidden">
              <p className="flex items-center gap-2 font-medium text-warning">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                Vendidos sem custo cadastrado: ficam fora da margem e do markup.
              </p>
              <p className="flex flex-wrap gap-x-3 gap-y-1">
                {semCusto.slice(0, 12).map((x) => (
                  <Link key={x.produto_id} href={`/produtos/${x.produto_id}`} className="underline">
                    {nomeProduto(x)}
                  </Link>
                ))}
                {semCusto.length > 12 && <span>e mais {semCusto.length - 12}</span>}
              </p>
            </div>
          )}
          <GraficoBarras titulo={`${titulo}: os 10 primeiros`} barras={grafico} />
          <Barra
            esquerda={`${periodoTxt}: ${produtos.length} ${produtos.length === 1 ? "produto" : "produtos"} com custo.`}
            exportar={<Exportar arquivo={nomeArquivo(titulo, p.de, p.ate)} cabecalho={linhasTopo} planilhas={[{ nome: titulo, colunas, linhas }]} />}
          />
          <div className="rounded-lg border bg-card p-2 print:border-0 print:p-0">
            <TabelaRelatorio
              key={`${metrica}-${sentido}`}
              colunas={colunas}
              linhas={linhas}
              ordemInicial={{ chave: metrica, sentido: sentido === "maior" ? "desc" : "asc" }}
              rodape={{
                valor: tot.valor_com_custo,
                custo: tot.custo,
                lucro: tot.valor_com_custo - tot.custo,
                margem: margemAtual,
                markup: markupDe(tot),
              }}
            />
          </div>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// 6. Comprados juntos
// ---------------------------------------------------------------------------
async function Juntos({ ctx }: { ctx: Contexto }) {
  const { p, busca } = ctx;
  const produto = /^[0-9a-f-]{36}$/i.test(primeiro(busca.produto)) ? primeiro(busca.produto) : "";
  const supabase = await criarClienteServidor();
  const [{ data, error }, { data: prod }] = await Promise.all([
    supabase.rpc("relatorio_comprados_juntos", { p_inicio: p.de, p_fim: p.ate, p_produto: produto || undefined }),
    produto ? supabase.from("produtos").select("nome").eq("id", produto).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const filtros = (
    <FiltrosRelatorio valores={valoresFiltro(ctx, { produto: produto || undefined })} marcas={ctx.marcas} hoje={ctx.hoje} produtoNome={prod?.nome} />
  );
  if (error)
    return (
      <>
        {filtros}
        <EstadoErro titulo="Não foi possível montar o relatório." />
      </>
    );

  const r = data as unknown as ComprasJuntas;
  const titulo = prod ? `Comprados junto com ${prod.nome}` : "Comprados juntos";
  const periodoTxt = textoPeriodo(p.de, p.ate);
  const linhasTopo = topo(ctx, titulo, periodoTxt);
  const nome = (x: { nome: string; marca: string | null }) => [x.marca, x.nome].filter(Boolean).join(" · ");
  const vendas = Number(r.resumo.vendas);
  const multi = Number(r.resumo.vendas_multi);

  const colunas: ColunaRelatorio[] = [
    { chave: "a", rotulo: "Produto", tipo: "texto" },
    { chave: "b", rotulo: "Sai junto com", tipo: "texto" },
    { chave: "juntas", rotulo: "Vendas juntas", tipo: "inteiro" },
    { chave: "a_leva_b", rotulo: "Quem leva o 1º leva o 2º", tipo: "pct" },
    { chave: "b_leva_a", rotulo: "Quem leva o 2º leva o 1º", tipo: "pct" },
  ];
  // Com o filtro de um produto, ele fica sempre na primeira coluna.
  const linhas: LinhaRelatorio[] = r.pares.map((x) => {
    const inverte = produto && x.b.id === produto;
    const [a, b] = inverte ? [x.b, x.a] : [x.a, x.b];
    return {
      id: `${x.a.id}-${x.b.id}`,
      link: `/relatorios?aba=juntos&periodo=${p.periodo}${p.periodo === "datas" ? `&de=${p.de}&ate=${p.ate}` : ""}&produto=${a.id}`,
      celulas: {
        a: nome(a),
        b: nome(b),
        juntas: Number(x.juntas),
        a_leva_b: Number(inverte ? x.b_leva_a : x.a_leva_b),
        b_leva_a: Number(inverte ? x.a_leva_b : x.b_leva_a),
      },
    };
  });
  const grafico: BarraGrafico[] = linhas.slice(0, 10).map((l) => ({
    rotulo: `${l.celulas.a} + ${l.celulas.b}`,
    valor: Number(l.celulas.juntas),
    texto: `${l.celulas.juntas} vendas`,
  }));

  return (
    <>
      {filtros}
      <AvisoDatas p={p} />
      <CabecalhoImpressao linhas={linhasTopo} />
      {!vendas ? (
        <EstadoVazio titulo="Nenhuma venda neste período" descricao={`Período: ${periodoTxt}.`} />
      ) : (
        <>
          <Numeros
            itens={[
              { rotulo: "Vendas", valor: vendas.toLocaleString("pt-BR") },
              { rotulo: "Com mais de um produto", valor: multi.toLocaleString("pt-BR"), nota: vendas ? `${pct((multi / vendas) * 100)} das vendas` : undefined },
              { rotulo: "Produtos por venda", valor: Number(r.resumo.media_produtos).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) },
              { rotulo: "Pares frequentes", valor: String(linhas.length), nota: "2 ou mais vendas juntas" },
            ]}
          />
          {!linhas.length ? (
            <EstadoVazio titulo="Nenhum par com 2 ou mais vendas juntas" descricao="Tente um período maior." />
          ) : (
            <>
              <GraficoBarras titulo="Os 10 pares mais frequentes" barras={grafico} />
              <Barra
                esquerda="Clique no produto para ver tudo o que sai junto com ele. Bom para montar kit, combo e sugestão no balcão."
                exportar={<Exportar arquivo={nomeArquivo(titulo, p.de, p.ate)} cabecalho={linhasTopo} planilhas={[{ nome: "Comprados juntos", colunas, linhas }]} />}
              />
              <div className="rounded-lg border bg-card p-2 print:border-0 print:p-0">
                <TabelaRelatorio colunas={colunas} linhas={linhas} ordemInicial={{ chave: "juntas", sentido: "desc" }} />
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
