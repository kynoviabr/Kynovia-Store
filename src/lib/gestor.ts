// App do gestor (M13). Constantes e textos usados no navegador e no servidor.
// O nome fica só aqui e no manifesto (que lê daqui), para dar para trocar depois.

export const NOME_APP_GESTOR = "Kynovia Loja Gestor";
export const NOME_CURTO_APP_GESTOR = "Loja Gestor";
// Cor do app instalado (barra do celular, manifesto e ícone). Espelha o token --primary,
// que não chega a esses lugares por não serem CSS.
export const COR_APP_GESTOR = "#635bff";
export const COR_FUNDO_APP_GESTOR = "#ffffff";

export type TipoAvisoGestor = "venda" | "cancelamento" | "fechamento" | "desconto" | "resumo" | "teste";

export type PreferenciasGestor = {
  venda: boolean;
  cancelamento: boolean;
  fechamento: boolean;
  desconto: boolean;
  resumo_dia: boolean;
  esconder_valores: boolean;
};

export const PREFERENCIAS_PADRAO: PreferenciasGestor = {
  venda: true,
  cancelamento: true,
  fechamento: true,
  desconto: false,
  resumo_dia: false,
  esconder_valores: false,
};

// Ordem e textos da tela de preferências.
export const AVISOS_GESTOR: { chave: Exclude<keyof PreferenciasGestor, "esconder_valores">; nome: string; exemplo: string }[] = [
  { chave: "venda", nome: "Venda concluída", exemplo: "Venda nº 42 · R$ 189,90 · Ana" },
  { chave: "cancelamento", nome: "Venda cancelada", exemplo: "Venda nº 40 cancelada por Bruno · R$ 59,90" },
  { chave: "fechamento", nome: "Fechamento do caixa", exemplo: "Caixa fechado · R$ 1.240,00 · diferença −R$ 10,00" },
  { chave: "desconto", nome: "Desconto acima do limite", exemplo: "Desconto de 25% liberado na venda nº 43 por Carla" },
  { chave: "resumo_dia", nome: "Resumo do dia, às 20 h", exemplo: "Hoje: R$ 2.180,00 em 14 vendas" },
];

// Para onde o toque no aviso leva.
export function destinoAviso(tipo: string, ref: string | null) {
  if ((tipo === "venda" || tipo === "cancelamento" || tipo === "desconto") && ref) return `/gestor/vendas/${ref}`;
  if (tipo === "fechamento") return "/gestor/resumo#fechamentos";
  return "/gestor";
}

// Formato das respostas das funções do banco usadas pelas telas.
export type Numeros = { vendas: number; total: number; ticket: number; devolucoes: number };

export type GestorHoje = {
  loja: string;
  hoje: Numeros;
  anterior: Numeros;
  caixa: { aberto_em: string; aberto_por: string | null; dinheiro: number } | null;
  ultimo_fechamento: { fechado_em: string; fechado_por: string | null; diferenca: number } | null;
  formas: { nome: string; valor: number }[];
  ultimas: { id: string; numero: number; criada_em: string; total: number; vendedor: string | null }[];
};

export type GestorVendas = {
  dia: string;
  vendas: { id: string; numero: number; criada_em: string; total: number; estado: string; vendedor: string | null; formas: string | null }[];
};

export type GestorVenda = {
  id: string;
  numero: number;
  criada_em: string;
  estado: string;
  subtotal: number;
  desconto: number;
  total: number;
  troco: number;
  vendedor: string | null;
  registrada_por: string | null;
  desconto_liberado_por: string | null;
  cliente: string | null;
  cancelada_por: string | null;
  cancelada_em: string | null;
  motivo_cancelamento: string | null;
  itens: { descricao: string; quantidade: number; preco: number; desconto: number; total: number }[];
  pagamentos: { nome: string; valor: number; parcelas: number | null }[];
};

export type GestorResumo = {
  semana: Numeros;
  semana_anterior: Numeros;
  mes: Numeros;
  mes_anterior: Numeros;
  vendedores: { nome: string; vendas: number; total: number }[];
  fechamentos: { id: string; fechado_em: string; fechado_por: string | null; esperado: number; contado: number; diferenca: number }[];
};
