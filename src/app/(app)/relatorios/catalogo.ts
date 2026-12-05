import {
  ArrowDownWideNarrow,
  Boxes,
  Hourglass,
  PackageX,
  Percent,
  RefreshCw,
  ShoppingBasket,
  Tag,
  TrendingUp,
  Truck,
  type LucideIcon,
} from "lucide-react";

// Catálogo dos relatórios (docs/ux/modernizacao-ux-cx.md): cada um com ícone e uma frase do que responde.
// Cada grupo vira uma pílula no topo da tela; um grupo novo é só mais uma entrada em GRUPOS.
// "secao" (opcional) separa o menu de um grupo em blocos quando ele crescer.
export type Info = {
  nome: string;
  descricao: string;
  icone: LucideIcon;
  secao?: string;
};

export const VENDAS = {
  vendidos: {
    nome: "Mais vendidos",
    descricao: "O que mais vendeu, em valor ou unidades",
    icone: TrendingUp,
  },
  menos: {
    nome: "Menos vendidos",
    descricao: "O que vendeu pouco no período",
    icone: ArrowDownWideNarrow,
  },
  sem_saida: {
    nome: "Sem saída",
    descricao: "Parados há 30, 60 ou 90 dias",
    icone: PackageX,
  },
  margem: {
    nome: "Maior margem",
    descricao: "Onde está o lucro de cada venda",
    icone: Percent,
  },
  markup: {
    nome: "Maior markup",
    descricao: "Quanto o preço cobre o custo",
    icone: Tag,
  },
  juntos: {
    nome: "Comprados juntos",
    descricao: "Produtos que saem na mesma venda",
    icone: ShoppingBasket,
  },
} satisfies Record<string, Info>;

export const ESTOQUE = {
  valor: {
    nome: "Valor em estoque",
    descricao: "Quanto há na loja, ao custo e à venda",
    icone: Boxes,
  },
  giro_maior: {
    nome: "Maior giro",
    descricao: "O que vende rápido perto do estoque",
    icone: RefreshCw,
  },
  giro_menor: {
    nome: "Menor giro",
    descricao: "O que demora a sair da prateleira",
    icone: Hourglass,
  },
  recompra: {
    nome: "Recompra",
    descricao: "O que comprar e de qual fornecedor",
    icone: Truck,
  },
} satisfies Record<string, Info>;

export type Aba = keyof typeof VENDAS | keyof typeof ESTOQUE;
export const INFO: Record<Aba, Info> = { ...VENDAS, ...ESTOQUE };
export const GRUPOS: { titulo: string; abas: Aba[] }[] = [
  { titulo: "Vendas", abas: Object.keys(VENDAS) as Aba[] },
  { titulo: "Estoque", abas: Object.keys(ESTOQUE) as Aba[] },
];
