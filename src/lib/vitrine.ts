// Vitrine (M4): tipos e filtros compartilhados entre a tela e as ações do servidor.

export type TamanhoVitrine = {
  id: string;
  nome: string;
  volume: number | null;
  unidade: string;
  preco: number;
  // 0 esgotado, 1 últimas unidades (1 ou 2), 2 disponível. O número exato não sai do banco.
  saldo: 0 | 1 | 2;
};

export type CartaoVitrine = {
  id: string;
  nome: string;
  marca: string | null;
  tipo: string;
  concentracao: string | null;
  genero: string | null;
  descricao: string | null;
  foto: string | null;
  mais_vendido: boolean;
  esgotado: boolean;
  exato: boolean;
  tamanhos: TamanhoVitrine[];
};

export type PaginaVitrine = { itens: CartaoVitrine[]; total: number; tem_mais: boolean };

export type ItemCarrinho = { item_id: number; variacao_id: string; quantidade: number; preco: number; descricao: string };
export type Carrinho = { id: string; itens: ItemCarrinho[]; unidades: number; total: number };

export type VendaEsperando = {
  id: string;
  referencia: string | null;
  montado_por: string | null;
  enviado_em: string;
  resumo: Carrinho;
};

export const VOLUMES = {
  ate30: "Até 30 ml",
  "31a60": "31 a 60 ml",
  "61a100": "61 a 100 ml",
  mais100: "Mais de 100 ml",
} as const;

export const ORDENS = {
  vendidos: "Mais vendidos",
  menor_preco: "Menor preço",
  maior_preco: "Maior preço",
  az: "A–Z",
} as const;

export type FiltrosVitrine = {
  q: string;
  marca: string;
  tipo: string;
  genero: string;
  concentracao: string;
  volume: string;
  preco_min: string;
  preco_max: string;
  estoque: boolean;
  ordem: string;
};

export const SALDO_TEXTO = { 0: "Esgotado", 1: "Últimas unidades", 2: "Disponível" } as const;

export function normalizarCarrinho(c: unknown): Carrinho | null {
  if (!c) return null;
  const x = c as Carrinho;
  return {
    id: x.id,
    unidades: Number(x.unidades),
    total: Number(x.total),
    itens: (x.itens ?? []).map((i) => ({ ...i, quantidade: Number(i.quantidade), preco: Number(i.preco) })),
  };
}

export function quantidadeNoCarrinho(carrinho: Carrinho | null, variacao: string) {
  return carrinho?.itens.find((i) => i.variacao_id === variacao)?.quantidade ?? 0;
}
