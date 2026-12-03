// Relatórios de venda (M8): tipos, agrupamento por produto, curva ABC, margem e markup.
// O banco entrega por tamanho (variação); a tela agrupa por produto, com os tamanhos dentro.
import { formatarData, formatarMoeda } from "@/lib/formatos";

export type TipoColuna = "texto" | "inteiro" | "moeda" | "pct" | "data" | "decimal";
export type Valor = string | number | null;

export function formatarValor(v: Valor, tipo: TipoColuna) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string" && tipo !== "data") return v;
  switch (tipo) {
    case "moeda":
      return formatarMoeda(Number(v));
    case "pct":
      return `${(Math.round(Number(v) * 10) / 10).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
    case "inteiro":
      return Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 });
    case "decimal":
      return Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
    case "data":
      return formatarData(String(v));
    default:
      return String(v);
  }
}


export type LinhaVenda = {
  variacao_id: string;
  produto_id: string;
  produto: string;
  variacao: string;
  codigo: string;
  marca: string | null;
  tipo: string;
  genero: string | null;
  quantidade: number;
  valor: number;
  valor_com_custo: number;
  custo: number;
  quantidade_sem_custo: number;
  devolvidas: number;
  saldo: number;
};

export type Classe = "A" | "B" | "C";

export type ProdutoVenda = Omit<LinhaVenda, "variacao_id" | "variacao" | "codigo"> & {
  tamanhos: LinhaVenda[];
  classe?: Classe;
  anterior?: { quantidade: number; valor: number } | null;
};

export type LinhaSemSaida = {
  variacao_id: string;
  produto_id: string;
  produto: string;
  variacao: string;
  codigo: string;
  marca: string | null;
  tipo: string;
  genero: string | null;
  saldo: number;
  custo: number | null;
  valor: number | null;
  ultima_venda: string | null;
  ultima_entrada: string | null;
  dias_sem_venda: number;
};

export type ParJuntos = {
  a: { id: string; nome: string; marca: string | null };
  b: { id: string; nome: string; marca: string | null };
  juntas: number;
  a_leva_b: number;
  b_leva_a: number;
};

export type ComprasJuntas = { resumo: { vendas: number; vendas_multi: number; media_produtos: number }; pares: ParJuntos[] };

const num = (v: unknown) => Number(v ?? 0);

export function normalizarVendas(dados: unknown): LinhaVenda[] {
  return ((dados ?? []) as LinhaVenda[]).map((l) => ({
    ...l,
    quantidade: num(l.quantidade),
    valor: num(l.valor),
    valor_com_custo: num(l.valor_com_custo),
    custo: num(l.custo),
    quantidade_sem_custo: num(l.quantidade_sem_custo),
    devolvidas: num(l.devolvidas),
    saldo: num(l.saldo),
  }));
}

export function normalizarSemSaida(dados: unknown): LinhaSemSaida[] {
  return ((dados ?? []) as LinhaSemSaida[]).map((l) => ({
    ...l,
    saldo: num(l.saldo),
    custo: l.custo === null ? null : num(l.custo),
    valor: l.valor === null ? null : num(l.valor),
    dias_sem_venda: num(l.dias_sem_venda),
  }));
}

// Soma os tamanhos de cada produto.
export function agruparPorProduto(linhas: LinhaVenda[]): ProdutoVenda[] {
  const mapa = new Map<string, ProdutoVenda>();
  for (const l of linhas) {
    const p = mapa.get(l.produto_id);
    if (!p) {
      mapa.set(l.produto_id, {
        produto_id: l.produto_id,
        produto: l.produto,
        marca: l.marca,
        tipo: l.tipo,
        genero: l.genero,
        quantidade: l.quantidade,
        valor: l.valor,
        valor_com_custo: l.valor_com_custo,
        custo: l.custo,
        quantidade_sem_custo: l.quantidade_sem_custo,
        devolvidas: l.devolvidas,
        saldo: l.saldo,
        tamanhos: [l],
      });
      continue;
    }
    p.quantidade += l.quantidade;
    p.valor += l.valor;
    p.valor_com_custo += l.valor_com_custo;
    p.custo += l.custo;
    p.quantidade_sem_custo += l.quantidade_sem_custo;
    p.devolvidas += l.devolvidas;
    p.saldo += l.saldo;
    p.tamanhos.push(l);
  }
  return [...mapa.values()];
}

// Curva ABC pelo valor vendido: A até 80% do acumulado, B até 95%, C o resto.
// O produto que leva o acumulado além de 80% já é B (o primeiro da lista é sempre A).
export function aplicarABC(produtos: ProdutoVenda[]) {
  const total = produtos.reduce((s, p) => s + Math.max(p.valor, 0), 0);
  let acumulado = 0;
  [...produtos]
    .sort((a, b) => b.valor - a.valor)
    .forEach((p, i) => {
      acumulado += Math.max(p.valor, 0);
      const parte = total > 0 ? acumulado / total : 1;
      p.classe = i === 0 || parte <= 0.8 ? "A" : parte <= 0.95 ? "B" : "C";
    });
  return produtos;
}

// Margem: quanto do preço é lucro. Markup: quanto foi somado ao custo. Só sobre os itens com custo.
export const margemDe = (x: { valor_com_custo: number; custo: number }) =>
  x.valor_com_custo > 0 ? ((x.valor_com_custo - x.custo) / x.valor_com_custo) * 100 : null;
export const markupDe = (x: { valor_com_custo: number; custo: number }) =>
  x.custo > 0 ? ((x.valor_com_custo - x.custo) / x.custo) * 100 : null;

export const umaCasa = (v: number) => Math.round(v * 10) / 10;

// Período imediatamente anterior, com o mesmo número de dias.
export function periodoAnterior(de: string, ate: string) {
  const ini = new Date(`${de}T12:00:00Z`);
  const fim = new Date(`${ate}T12:00:00Z`);
  const dias = Math.round((fim.getTime() - ini.getTime()) / 86400000) + 1;
  const novoFim = new Date(ini.getTime() - 86400000);
  const novoIni = new Date(novoFim.getTime() - (dias - 1) * 86400000);
  return { de: novoIni.toISOString().slice(0, 10), ate: novoFim.toISOString().slice(0, 10) };
}

// Dias de cobertura: quanto o saldo dura na venda média do período.
export function cobertura(saldo: number, vendidos: number, dias: number) {
  if (saldo <= 0) return 0;
  if (vendidos <= 0) return null;
  return Math.round(saldo / (vendidos / Math.max(dias, 1)));
}

export const FAIXAS_SEM_SAIDA = [
  { chave: "ate60", rotulo: "Até 60 dias", ate: 60 },
  { chave: "ate90", rotulo: "61 a 90 dias", ate: 90 },
  { chave: "ate180", rotulo: "91 a 180 dias", ate: 180 },
  { chave: "mais", rotulo: "Mais de 180 dias", ate: Infinity },
] as const;

// ---------------------------------------------------------------------------
// Estoque: valor, giro e recompra
// ---------------------------------------------------------------------------
type BaseTamanho = {
  variacao_id: string;
  produto_id: string;
  produto: string;
  variacao: string;
  codigo: string;
  marca: string | null;
  tipo?: string;
  genero?: string | null;
  fornecedor: string | null;
};

export type LinhaValorEstoque = BaseTamanho & {
  local_id: string;
  local: string;
  vende: boolean;
  saldo: number;
  custo: number | null;
  preco: number | null;
};

export type LinhaGiro = BaseTamanho & {
  vendido: number;
  saldo_ini: number;
  saldo_fim: number;
  saldo_atual: number;
  custo: number | null;
};

export type LinhaRecompra = BaseTamanho & {
  saldo_loja: number;
  saldo_outros: number;
  minimo: number;
  vendidos: number;
  venda_dia: number;
  cobertura_atual: number | null;
  sugerido: number;
  transferir: number;
  comprar: number;
  abaixo_minimo: boolean;
  ultimo_custo: number | null;
};

const numOuNulo = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function normalizarValorEstoque(dados: unknown): LinhaValorEstoque[] {
  return ((dados ?? []) as LinhaValorEstoque[]).map((l) => ({ ...l, saldo: num(l.saldo), custo: numOuNulo(l.custo), preco: numOuNulo(l.preco) }));
}

export function normalizarGiro(dados: unknown): LinhaGiro[] {
  return ((dados ?? []) as LinhaGiro[]).map((l) => ({
    ...l,
    vendido: num(l.vendido),
    saldo_ini: num(l.saldo_ini),
    saldo_fim: num(l.saldo_fim),
    saldo_atual: num(l.saldo_atual),
    custo: numOuNulo(l.custo),
  }));
}

export function normalizarRecompra(dados: unknown): LinhaRecompra[] {
  return ((dados ?? []) as LinhaRecompra[]).map((l) => ({
    ...l,
    saldo_loja: num(l.saldo_loja),
    saldo_outros: num(l.saldo_outros),
    minimo: num(l.minimo),
    vendidos: num(l.vendidos),
    venda_dia: num(l.venda_dia),
    cobertura_atual: numOuNulo(l.cobertura_atual),
    sugerido: num(l.sugerido),
    transferir: num(l.transferir),
    comprar: num(l.comprar),
    ultimo_custo: numOuNulo(l.ultimo_custo),
  }));
}

// Giro de um conjunto: vendido ÷ estoque médio. Com custo, pondera pelo custo (giro da loja).
export function giroDe(linhas: { vendido: number; saldo_ini: number; saldo_fim: number; custo?: number | null }[], porCusto = false) {
  const peso = (l: { custo?: number | null }) => (porCusto ? (l.custo ?? 0) : 1);
  const vendido = linhas.reduce((s, l) => s + l.vendido * peso(l), 0);
  const medio = linhas.reduce((s, l) => s + Math.max((l.saldo_ini + l.saldo_fim) / 2, 0) * peso(l), 0);
  return medio > 0 ? vendido / medio : null;
}

export const descreverTamanho = (l: { marca: string | null; produto: string; variacao: string }) =>
  [l.marca, l.produto, l.variacao].filter(Boolean).join(" · ");
