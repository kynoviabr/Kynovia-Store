// Tipos e auxiliares do M8 (painel, relatórios e reposição).

export type NumerosPeriodo = {
  vendas: number;
  total: number;
  ticket: number;
  devolucoes: number;
  lucro_bruto: number;
  sem_custo: number;
};

export type Painel = {
  hoje: NumerosPeriodo;
  hoje_anterior: NumerosPeriodo;
  mes: NumerosPeriodo;
  mes_anterior: NumerosPeriodo;
  grafico: { dia: string; total: number }[];
  caixa: { id: string; aberto_em: string; dinheiro: number; esquecido: boolean } | null;
  atencao: {
    perdas_pendentes: number;
    contas_vencidas: { quantidade: number; valor: number };
    contas_semana: { quantidade: number; valor: number };
    fiados_vencidos: { quantidade: number; valor: number };
    abaixo_minimo: number;
    sem_custo_mes: number;
    ajustes_semana: { quando: string; produto: string; quantidade: number; valor: number; quem: string | null }[];
  };
  checklist: { caixa: boolean; forma_pagamento: boolean; produto: boolean; estoque_contado: boolean; completo: boolean } | null;
  top_produtos: { variacao_id: string; produto: string; quantidade: number; valor: number }[];
  vendedores: { vendedor_id: string | null; nome: string; vendas: number; total: number }[];
};

export type PainelCaixa = {
  caixa: { id: string; aberto_em: string; esquecido: boolean } | null;
  minhas_vendas: { vendas: number; total: number };
  minhas_perdas: {
    id: string;
    produto: string;
    quantidade: number;
    motivo: string;
    estado: "pendente" | "aprovada" | "recusada";
    registrada_em: string;
    motivo_recusa: string | null;
  }[];
};

export type VendaProduto = {
  variacao_id: string;
  produto: string;
  variacao: string;
  marca: string | null;
  tipo: string;
  quantidade: number;
  valor: number;
  valor_com_custo: number;
  custo: number;
  quantidade_sem_custo: number;
  devolvidas: number;
};

export type ProdutoParado = {
  variacao_id: string;
  produto: string;
  variacao: string;
  marca: string | null;
  saldo: number;
  custo: number | null;
  valor: number | null;
  ultima_venda: string | null;
  ultima_entrada: string | null;
};

export type Reposicao = {
  variacao_id: string;
  produto: string;
  variacao: string;
  marca: string | null;
  codigo: string;
  saldo_loja: number;
  saldo_outros: number;
  minimo: number;
  vendidos: number;
  sugerido: number;
  transferir: number;
  comprar: number;
  abaixo_minimo: boolean;
  fornecedor: string | null;
  ultimo_custo: number | null;
};

// Data de hoje no fuso da loja, em yyyy-MM-dd.
export const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

// Soma dias a uma data yyyy-MM-dd.
export function somarDias(data: string, dias: number) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// Variação percentual com uma casa, ou null quando não há base.
export function variacaoPct(atual: number, anterior: number) {
  if (!anterior) return null;
  return Math.round(((atual - anterior) / Math.abs(anterior)) * 1000) / 10;
}

export const formatarPct = (v: number) => `${String(v).replace(".", ",")}%`;
