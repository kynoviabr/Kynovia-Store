import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle } from "lucide-react";
import { BaixarPlanilha } from "@/components/baixar-planilha";
import { EstadoCarregando, EstadoErro, EstadoVazio, SemPermissao } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TIPOS } from "@/lib/catalogo";
import { descreverVariacao } from "@/lib/estoque";
import { formatarData, formatarMoeda } from "@/lib/formatos";
import { formatarPct, hojeSP, somarDias, type ProdutoParado, type VendaProduto } from "@/lib/painel";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarMarcas } from "../produtos/dados";
import { FiltroDias, FiltrosVendas, PERIODOS } from "./componentes";

type Busca = Awaited<PageProps<"/relatorios">["searchParams"]>;
const ABAS = { ranking: "Ranking", margem: "Margem", parados: "Parados" } as const;
type Aba = keyof typeof ABAS;
const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const dataValida = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const num = (v: number) => v.toFixed(2).replace(".", ",");

export default function PaginaRelatorios({ searchParams }: PageProps<"/relatorios">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={6} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// Período escolhido: datas inclusivas, no fuso da loja.
function resolverPeriodo(busca: Busca, hoje: string) {
  const periodo = primeiro(busca.periodo) in PERIODOS ? primeiro(busca.periodo) : "mes";
  const inicioMes = `${hoje.slice(0, 7)}-01`;
  switch (periodo) {
    case "hoje":
      return { periodo, de: hoje, ate: hoje };
    case "7d":
      return { periodo, de: somarDias(hoje, -6), ate: hoje };
    case "mes_anterior": {
      const fim = somarDias(inicioMes, -1);
      return { periodo, de: `${fim.slice(0, 7)}-01`, ate: fim };
    }
    case "datas": {
      const de = primeiro(busca.de);
      const ate = primeiro(busca.ate);
      if (dataValida(de) && dataValida(ate) && de <= ate && ate <= hoje) return { periodo, de, ate };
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
  const aba: Aba = primeiro(busca.aba) in ABAS ? (primeiro(busca.aba) as Aba) : "ranking";

  return (
    <>
      <header>
        <h1 className="text-2xl">Relatórios</h1>
        <p className="text-sm text-muted-foreground">O que vende, quanto sobra de cada venda e o que está parado no estoque.</p>
      </header>
      <nav aria-label="Relatórios" className="flex flex-wrap gap-1 border-b">
        {(Object.keys(ABAS) as Aba[]).map((a) => (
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
            {ABAS[a]}
          </Link>
        ))}
      </nav>
      {aba === "parados" ? <Parados busca={busca} /> : <Vendas aba={aba} busca={busca} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Ranking e Margem
// ---------------------------------------------------------------------------
async function Vendas({ aba, busca }: { aba: "ranking" | "margem"; busca: Busca }) {
  const hoje = hojeSP();
  const p = resolverPeriodo(busca, hoje);
  const tipo = primeiro(busca.tipo);
  const marca = primeiro(busca.marca);
  const ordem = primeiro(busca.ordem) === "quantidade" ? "quantidade" : "valor";
  const tipoValido = tipo in TIPOS || tipo === "kit";
  const marcaValida = /^[0-9a-f-]{36}$/i.test(marca);

  const supabase = await criarClienteServidor();
  const [{ data, error }, { marcas }] = await Promise.all([
    supabase.rpc("vendas_por_produto", {
      p_inicio: p.de,
      p_fim: p.ate,
      p_tipo: tipoValido ? tipo : undefined,
      p_marca: marcaValida ? marca : undefined,
    }),
    carregarMarcas(),
  ]);

  const filtros = (
    <FiltrosVendas
      aba={aba}
      periodo={p.periodo}
      de={p.de}
      ate={p.ate}
      tipo={tipoValido ? tipo : ""}
      marca={marcaValida ? marca : ""}
      ordem={ordem}
      marcas={marcas.map((m) => ({ id: m.id, nome: m.nome }))}
      hoje={hoje}
    />
  );
  if (error) return <>{filtros}<EstadoErro titulo="Não foi possível montar o relatório." /></>;

  const linhas = ((data ?? []) as unknown as VendaProduto[]).map((l) => ({
    ...l,
    quantidade: Number(l.quantidade),
    valor: Number(l.valor),
    valor_com_custo: Number(l.valor_com_custo),
    custo: Number(l.custo),
    quantidade_sem_custo: Number(l.quantidade_sem_custo),
    devolvidas: Number(l.devolvidas),
  }));
  const textoPeriodo = p.de === p.ate ? formatarData(`${p.de}T12:00:00Z`) : `${formatarData(`${p.de}T12:00:00Z`)} a ${formatarData(`${p.ate}T12:00:00Z`)}`;
  const aviso = "invalido" in p && p.invalido && (
    <p role="alert" className="text-sm text-destructive">
      Datas inválidas: o início vem antes do fim, e nenhuma pode ser depois de hoje. Mostrando o mês atual.
    </p>
  );

  if (!linhas.length)
    return (
      <>
        {filtros}
        {aviso}
        <EstadoVazio titulo="Nenhuma venda neste período" descricao={`Período: ${textoPeriodo}.`} />
      </>
    );

  const nomeArquivo = `${aba}-${p.de}-a-${p.ate}.csv`;

  if (aba === "ranking") {
    const ordenadas = [...linhas].sort((a, b) => (ordem === "quantidade" ? b.quantidade - a.quantidade : b.valor - a.valor));
    const total = linhas.reduce((s, l) => s + l.valor, 0);
    const unidades = linhas.reduce((s, l) => s + l.quantidade, 0);
    const part = (v: number) => (total > 0 ? formatarPct(Math.round((v / total) * 1000) / 10) : "—");
    return (
      <>
        {filtros}
        {aviso}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {textoPeriodo}: {unidades} {unidades === 1 ? "unidade" : "unidades"}, {formatarMoeda(total)}.
          </p>
          <BaixarPlanilha
            nome={nomeArquivo}
            cabecalho={["Produto", "Quantidade", "Valor", "Participação", "Devolvidas"]}
            linhas={ordenadas.map((l) => [descreverVariacao(l), String(l.quantidade), num(l.valor), part(l.valor), String(l.devolvidas)])}
          />
        </div>
        <Card className="shadow-card">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                  <TableHead className="text-right">Valor vendido</TableHead>
                  <TableHead className="text-right">Participação</TableHead>
                  <TableHead className="text-right">Devolvidas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordenadas.map((l, i) => (
                  <TableRow key={l.variacao_id}>
                    <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                    <TableCell className="whitespace-normal">
                      <Link href={`/estoque/${l.variacao_id}`} className="hover:underline">
                        {descreverVariacao(l)}
                      </Link>
                      {l.tipo === "kit" && (
                        <Badge variant="outline" className="ml-2">
                          Kit
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{l.quantidade}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarMoeda(l.valor)}</TableCell>
                    <TableCell className="text-right tabular-nums">{part(l.valor)}</TableCell>
                    <TableCell className="text-right tabular-nums">{l.devolvidas || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell />
                  <TableCell>Total</TableCell>
                  <TableCell className="text-right tabular-nums">{unidades}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarMoeda(total)}</TableCell>
                  <TableCell className="text-right tabular-nums">100%</TableCell>
                  <TableCell className="text-right tabular-nums">{linhas.reduce((s, l) => s + l.devolvidas, 0) || "—"}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </CardContent>
        </Card>
      </>
    );
  }

  // Margem: só sobre os itens com custo. Os sem custo ficam marcados e fora do total.
  // Margem: quanto do preço é lucro (lucro ÷ preço). Markup: quanto foi somado ao custo (lucro ÷ custo).
  const margem = (valor: number, custo: number) => (valor > 0 ? formatarPct(Math.round(((valor - custo) / valor) * 1000) / 10) : "—");
  const markup = (valor: number, custo: number) => (valor > 0 && custo > 0 ? formatarPct(Math.round(((valor - custo) / custo) * 1000) / 10) : "—");
  const ordenadas = [...linhas].sort((a, b) => b.valor_com_custo - b.custo - (a.valor_com_custo - a.custo));
  const totalValor = linhas.reduce((s, l) => s + l.valor_com_custo, 0);
  const totalCusto = linhas.reduce((s, l) => s + l.custo, 0);
  const semCusto = linhas.filter((l) => l.quantidade_sem_custo > 0);
  return (
    <>
      {filtros}
      {aviso}
      {semCusto.length > 0 && (
        <p className="flex items-start gap-2 rounded-md bg-warning-bg px-3 py-2 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span>
            {semCusto.length} {semCusto.length === 1 ? "produto teve venda" : "produtos tiveram venda"} sem custo cadastrado. Essas unidades ficam fora da margem.
            Cadastre o custo em Produtos para corrigir as próximas vendas.
          </span>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {textoPeriodo}: lucro bruto de {formatarMoeda(totalValor - totalCusto)}, margem de {margem(totalValor, totalCusto)} e markup de{" "}
          {markup(totalValor, totalCusto)}.
        </p>
        <BaixarPlanilha
          nome={nomeArquivo}
          cabecalho={["Produto", "Vendido com custo", "Custo", "Lucro bruto", "Margem", "Markup", "Unidades sem custo"]}
          linhas={ordenadas.map((l) => [
            descreverVariacao(l),
            num(l.valor_com_custo),
            num(l.custo),
            num(l.valor_com_custo - l.custo),
            margem(l.valor_com_custo, l.custo),
            markup(l.valor_com_custo, l.custo),
            String(l.quantidade_sem_custo),
          ])}
        />
      </div>
      <Card className="shadow-card">
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead className="text-right">Vendido</TableHead>
                <TableHead className="text-right">Custo</TableHead>
                <TableHead className="text-right">Lucro bruto</TableHead>
                <TableHead className="text-right">Margem</TableHead>
                <TableHead className="text-right">Markup</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ordenadas.map((l) => (
                <TableRow key={l.variacao_id}>
                  <TableCell className="whitespace-normal">
                    {descreverVariacao(l)}
                    {l.quantidade_sem_custo > 0 && (
                      <Badge variant="outline" className="ml-2 border-warning/40 bg-warning-bg text-warning">
                        {l.quantidade_sem_custo === l.quantidade ? "sem custo" : `${l.quantidade_sem_custo} sem custo`}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{l.valor_com_custo ? formatarMoeda(l.valor_com_custo) : "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{l.valor_com_custo ? formatarMoeda(l.custo) : "—"}</TableCell>
                  <TableCell className={l.valor_com_custo - l.custo < 0 ? "text-right text-destructive tabular-nums" : "text-right tabular-nums"}>
                    {l.valor_com_custo ? formatarMoeda(l.valor_com_custo - l.custo) : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{margem(l.valor_com_custo, l.custo)}</TableCell>
                  <TableCell className="text-right tabular-nums">{markup(l.valor_com_custo, l.custo)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Total</TableCell>
                <TableCell className="text-right tabular-nums">{formatarMoeda(totalValor)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatarMoeda(totalCusto)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatarMoeda(totalValor - totalCusto)}</TableCell>
                <TableCell className="text-right tabular-nums">{margem(totalValor, totalCusto)}</TableCell>
                <TableCell className="text-right tabular-nums">{markup(totalValor, totalCusto)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
          <dl className="mt-4 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
            <div>
              <dt className="inline font-medium text-foreground">Margem: </dt>
              <dd className="inline">
                quanto do preço de venda é lucro. Lucro bruto ÷ valor vendido. Ex.: custo R$ 40, venda R$ 100, margem de 60%.
              </dd>
            </div>
            <div>
              <dt className="inline font-medium text-foreground">Markup: </dt>
              <dd className="inline">quanto foi somado ao custo. Lucro bruto ÷ custo. No mesmo exemplo, markup de 150%.</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            O valor vendido já tem os descontos. O custo é o custo médio gravado no dia da venda. Taxas, comissões e despesas não entram aqui: estão no DRE.
          </p>
        </CardContent>
      </Card>
    </>
  );
}

// ---------------------------------------------------------------------------
// Produtos parados
// ---------------------------------------------------------------------------
async function Parados({ busca }: { busca: Busca }) {
  const dias = ["30", "60", "90"].includes(primeiro(busca.dias)) ? Number(primeiro(busca.dias)) : 60;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("produtos_parados", { p_dias: dias });
  if (error) return <><FiltroDias dias={dias} /><EstadoErro titulo="Não foi possível listar os produtos parados." /></>;
  const linhas = (data ?? []) as unknown as ProdutoParado[];
  const total = linhas.reduce((s, l) => s + Number(l.valor ?? 0), 0);
  const unidades = linhas.reduce((s, l) => s + Number(l.saldo), 0);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FiltroDias dias={dias} />
        <BaixarPlanilha
          nome={`parados-${dias}-dias.csv`}
          cabecalho={["Produto", "Saldo", "Custo", "Valor parado", "Última venda", "Última entrada"]}
          linhas={linhas.map((l) => [
            descreverVariacao(l),
            String(l.saldo),
            l.custo === null ? "" : num(Number(l.custo)),
            l.valor === null ? "" : num(Number(l.valor)),
            l.ultima_venda ? formatarData(l.ultima_venda) : "nunca vendeu",
            l.ultima_entrada ? formatarData(`${l.ultima_entrada}T12:00:00Z`) : "",
          ])}
        />
      </div>
      {!linhas.length ? (
        <EstadoVazio titulo={`Nenhum produto parado há ${dias} dias`} descricao="Nenhum produto com saldo ficou esse tempo sem vender." />
      ) : (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-md border bg-card px-3 py-2">
              <dt className="text-xs text-muted-foreground">Valor parado ao custo</dt>
              <dd className="font-heading text-xl font-semibold tabular-nums">{formatarMoeda(total)}</dd>
            </div>
            <div className="rounded-md border bg-card px-3 py-2">
              <dt className="text-xs text-muted-foreground">Produtos</dt>
              <dd className="font-heading text-xl font-semibold tabular-nums">{linhas.length}</dd>
            </div>
            <div className="rounded-md border bg-card px-3 py-2">
              <dt className="text-xs text-muted-foreground">Unidades</dt>
              <dd className="font-heading text-xl font-semibold tabular-nums">{unidades}</dd>
            </div>
          </dl>
          <Card className="shadow-card">
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                    <TableHead className="text-right">Valor parado</TableHead>
                    <TableHead>Última venda</TableHead>
                    <TableHead>Última entrada</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linhas.map((l) => (
                    <TableRow key={l.variacao_id}>
                      <TableCell className="whitespace-normal">
                        <Link href={`/estoque/${l.variacao_id}`} className="hover:underline">
                          {descreverVariacao(l)}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{l.saldo}</TableCell>
                      <TableCell className="text-right tabular-nums">{l.valor === null ? "sem custo" : formatarMoeda(Number(l.valor))}</TableCell>
                      <TableCell className="tabular-nums">{l.ultima_venda ? formatarData(l.ultima_venda) : "Nunca vendeu"}</TableCell>
                      <TableCell className="tabular-nums">{l.ultima_entrada ? formatarData(`${l.ultima_entrada}T12:00:00Z`) : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}
