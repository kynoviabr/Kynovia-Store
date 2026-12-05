import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { Indicador } from "@/components/indicador";
import { AlertTriangle, Coins, Receipt, Scale, TrendingDown, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { BaixarDre } from "./baixar";
import { FormularioFiltro } from "@/components/formulario-filtro";

type Dre = {
  mes: string;
  receita_vendas: number;
  fiado_recebido: number;
  fiado_perdoado?: number;
  devolucoes: number;
  receita_liquida: number;
  cmv: number;
  lucro_bruto: number;
  taxas: number;
  comissoes: number;
  perdas: number;
  diferenca_estoque: number;
  despesas: { categoria_id: string; categoria: string; valor: number }[];
  total_despesas: number;
  resultado: number;
  retiradas: number;
  resultado_apos_retiradas: number;
  compra_mercadoria: number;
  vendas: number;
  ticket_medio: number;
  itens_sem_custo: number;
};

const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const nomeMes = (mes: string) =>
  new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-01T00:00:00Z`));
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);

export default function PaginaDre({ searchParams }: PageProps<"/dre">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={6} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function Variacao({ atual, anterior, inverso }: { atual: number; anterior: number; inverso?: boolean }) {
  if (!anterior) return null;
  const v = pct(atual - anterior, Math.abs(anterior));
  if (v === null || v === 0) return <span className="text-xs text-muted-foreground">igual ao mês anterior</span>;
  const bom = inverso ? v < 0 : v > 0;
  const Icone = v > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={bom ? "inline-flex items-center gap-1 text-xs text-success" : "inline-flex items-center gap-1 text-xs text-destructive"}>
      <Icone className="size-3.5" aria-hidden />
      {v > 0 ? "+" : ""}
      {String(v).replace(".", ",")}% contra o mês anterior
    </span>
  );
}

function Numero({ rotulo, valor, anterior, moeda = true, extra, icone }: { rotulo: string; valor: number; anterior: number; moeda?: boolean; extra?: string; icone?: LucideIcon }) {
  return (
    <Indicador
      rotulo={rotulo}
      icone={icone}
      valor={
        <span className={valor < 0 ? "text-destructive" : ""}>
          {moeda ? formatarMoeda(valor) : valor}
          {extra && <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">{extra}</span>}
        </span>
      }
    >
      <Variacao atual={valor} anterior={anterior} />
    </Indicador>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/dre">["searchParams"] }) {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return <SemPermissao descricao="O DRE é de dono e gerente." link={{ href: "/pdv", texto: "Ir para o PDV" }} />;
  const busca = await searchParams;
  const atual = hojeSP().slice(0, 7);
  const pedido = (Array.isArray(busca.mes) ? busca.mes[0] : busca.mes) ?? "";
  const mes = /^\d{4}-\d{2}$/.test(pedido) && pedido <= atual ? pedido : atual;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("dre", { p_mes: `${mes}-01` });
  if (error || !data) return <EstadoErro titulo="Não foi possível montar o DRE." />;
  const { atual: a, anterior: b } = data as unknown as { atual: Dre; anterior: Dre };
  const despesasAnteriores = Object.fromEntries(b.despesas.map((d) => [d.categoria_id, Number(d.valor)]));
  const categorias = [...new Map([...a.despesas, ...b.despesas].map((d) => [d.categoria_id, d.categoria])).entries()];

  type Linha = { rotulo: ReactNode; texto: string; a: number; b: number; tipo: "total" | "menos" | "mais" | "detalhe"; link?: string };
  const linhas: Linha[] = [
    { rotulo: "Receita de vendas", texto: "Receita de vendas", a: a.receita_vendas, b: b.receita_vendas, tipo: "mais", link: "/vendas" },
    { rotulo: "(−) Devoluções", texto: "Devoluções", a: a.devolucoes, b: b.devolucoes, tipo: "menos" },
    { rotulo: "Receita líquida", texto: "Receita líquida", a: a.receita_liquida, b: b.receita_liquida, tipo: "total" },
    { rotulo: "(−) Custo das mercadorias vendidas", texto: "Custo das mercadorias vendidas", a: a.cmv, b: b.cmv, tipo: "menos" },
    { rotulo: "Lucro bruto", texto: "Lucro bruto", a: a.lucro_bruto, b: b.lucro_bruto, tipo: "total" },
    { rotulo: "(−) Taxas da maquininha", texto: "Taxas da maquininha", a: a.taxas, b: b.taxas, tipo: "menos", link: "/configuracoes/vendas" },
    { rotulo: "(−) Comissões", texto: "Comissões", a: a.comissoes, b: b.comissoes, tipo: "menos", link: `/comissoes?mes=${mes}` },
    { rotulo: "(−) Perdas", texto: "Perdas", a: a.perdas, b: b.perdas, tipo: "menos", link: "/estoque/perdas?aba=aprovada" },
    { rotulo: "(±) Diferença de estoque", texto: "Diferença de estoque", a: a.diferenca_estoque, b: b.diferenca_estoque, tipo: "menos", link: "/estoque/contagens" },
    { rotulo: "(−) Despesas", texto: "Despesas", a: a.total_despesas, b: b.total_despesas, tipo: "menos", link: `/despesas?aba=pagas&mes=${mes}` },
    ...categorias.map(([id, nome]): Linha => ({
      rotulo: nome,
      texto: `  ${nome}`,
      a: Number(a.despesas.find((d) => d.categoria_id === id)?.valor ?? 0),
      b: despesasAnteriores[id] ?? 0,
      tipo: "detalhe",
    })),
    { rotulo: "Resultado do mês", texto: "Resultado do mês", a: a.resultado, b: b.resultado, tipo: "total" },
    { rotulo: "(−) Retirada do dono", texto: "Retirada do dono", a: a.retiradas, b: b.retiradas, tipo: "menos" },
    { rotulo: "Resultado depois da retirada", texto: "Resultado depois da retirada", a: a.resultado_apos_retiradas, b: b.resultado_apos_retiradas, tipo: "total" },
  ];
  const sinal = (l: Linha, v: number) => (l.tipo === "menos" || l.tipo === "detalhe" ? -v : v);
  // Zero aparece como travessão, para não virar "−R$ 0,00".
  const valor = (v: number) => (Math.abs(v) < 0.005 ? "—" : formatarMoeda(v));
  const cabecalhoMes = nomeMes(mes).replace(/^./, (c) => c.toUpperCase());
  const margem = pct(a.resultado, a.receita_liquida);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">DRE</h1>
          <p className="text-sm text-muted-foreground">Resultado de {nomeMes(mes)}, pelo que entrou e saiu no mês.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <FormularioFiltro action="/dre" className="flex items-end gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="mes">Mês</Label>
              <Input id="mes" name="mes" type="month" defaultValue={mes} max={atual} className="h-9" />
            </div>
            <Button type="submit" variant="outline" className="h-9">
              Ver
            </Button>
          </FormularioFiltro>
          <BaixarDre
            nome={`dre-${mes}.csv`}
            linhas={linhas.map((l) => [l.texto, sinal(l, l.a).toFixed(2).replace(".", ","), sinal(l, l.b).toFixed(2).replace(".", ",")])}
          />
        </div>
      </header>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Numero rotulo="Receita líquida" valor={a.receita_liquida} anterior={b.receita_liquida} icone={Wallet} />
        <Numero rotulo="Lucro bruto" valor={a.lucro_bruto} anterior={b.lucro_bruto} icone={Coins} />
        <Numero rotulo="Resultado" valor={a.resultado} anterior={b.resultado} icone={Scale} extra={margem === null ? undefined : `${String(margem).replace(".", ",")}%`} />
        <Numero rotulo={`${a.vendas} ${a.vendas === 1 ? "venda" : "vendas"} · ticket médio`} valor={a.ticket_medio} anterior={b.ticket_medio} icone={Receipt} />
      </dl>

      {a.itens_sem_custo > 0 && (
        <p className="flex items-start gap-2 rounded-xl border border-warning/20 bg-warning-bg px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span>
            {a.itens_sem_custo} {a.itens_sem_custo === 1 ? "item vendido estava" : "itens vendidos estavam"} sem custo e entraram com custo zero. O lucro está maior do que o real.{" "}
            <Link href="/estoque" className="font-medium underline">
              Ver estoque
            </Link>
          </span>
        </p>
      )}

      {!a.vendas && !a.total_despesas && !a.perdas ? (
        <p className="rounded-md border border-dashed px-3 py-8 text-center text-sm text-muted-foreground">Nenhuma venda ou despesa neste mês.</p>
      ) : (
        <Card className="shadow-card">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Linha</TableHead>
                  <TableHead className="text-right">{cabecalhoMes}</TableHead>
                  <TableHead className="text-right">Mês anterior</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.map((l, n) => (
                  <TableRow key={n} className={l.tipo === "total" ? "bg-subtle font-medium" : undefined}>
                    <TableCell className={l.tipo === "detalhe" ? "pl-8 text-muted-foreground" : undefined}>
                      {l.link ? (
                        <Link href={l.link} className="hover:underline">
                          {l.rotulo}
                        </Link>
                      ) : (
                        l.rotulo
                      )}
                    </TableCell>
                    <TableCell className={sinal(l, l.a) < 0 && l.tipo === "total" ? "text-right text-destructive tabular-nums" : "text-right tabular-nums"}>
                      {valor(sinal(l, l.a))}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground tabular-nums">{valor(sinal(l, l.b))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {a.fiado_recebido > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">A receita inclui {formatarMoeda(a.fiado_recebido)} de fiado recebido no mês.</p>
            )}
            {Number(a.fiado_perdoado ?? 0) > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                Fora do resultado: {formatarMoeda(Number(a.fiado_perdoado))} em fiado perdoado no mês. Nunca entrou como receita, então não muda o
                resultado.{" "}
                <Link href="/fiado" className="underline">
                  Ver fiado
                </Link>
              </p>
            )}
            {a.compra_mercadoria > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                Fora do resultado: {formatarMoeda(a.compra_mercadoria)} em compra de mercadoria. O custo dela entra no CMV quando o produto é vendido.
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
