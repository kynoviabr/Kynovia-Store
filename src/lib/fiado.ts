// Controle de fiado (M4): tipos, faixas de atraso e a mensagem de cobrança pelo WhatsApp.
import { formatarMoeda } from "@/lib/formatos";

export type FiadoLinha = {
  id: string;
  cliente_id: string;
  cliente: string;
  telefone: string | null;
  venda_id: string;
  numero: number;
  venda_em: string;
  vencimento: string;
  valor: number;
  recebido: number;
  aberto: number;
  dias: number;
  cobrado_em: string | null;
};

export type ResumoFiados = {
  a_receber: number;
  fiados: number;
  vencido: number;
  clientes_vencidos: number;
  vence_7: number;
  vence_7_qtd: number;
  recebido_mes: number;
  faixas: Record<Faixa, number>;
};

export type RecebimentoFiado = {
  id: number;
  quando: string;
  cliente_id: string;
  cliente: string;
  venda_id: string;
  numero: number;
  forma: string;
  valor: number;
  quem: string | null;
};

export const FAIXAS = {
  a_vencer: "A vencer",
  d1_30: "1 a 30 dias",
  d31_60: "31 a 60 dias",
  d61_90: "61 a 90 dias",
  d90: "Mais de 90 dias",
} as const;
export type Faixa = keyof typeof FAIXAS;

export function faixaDoAtraso(dias: number): Faixa {
  if (dias <= 0) return "a_vencer";
  if (dias <= 30) return "d1_30";
  if (dias <= 60) return "d31_60";
  if (dias <= 90) return "d61_90";
  return "d90";
}

export const SITUACOES = {
  todos: "Todos",
  vencidos: "Vencidos",
  semana: "Vencem em 7 dias",
  a_vencer: "A vencer",
} as const;
export type Situacao = keyof typeof SITUACOES;

export function naSituacao(f: Pick<FiadoLinha, "dias">, s: Situacao) {
  if (s === "vencidos") return f.dias > 0;
  if (s === "semana") return f.dias >= -7 && f.dias <= 0;
  if (s === "a_vencer") return f.dias <= 0;
  return true;
}

// yyyy-MM-dd → dd/MM/yyyy, sem passar por fuso.
export const dataCurta = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export function textoAtraso(dias: number) {
  if (dias > 0) return dias === 1 ? "1 dia de atraso" : `${dias} dias de atraso`;
  if (dias === 0) return "Vence hoje";
  return dias === -1 ? "Vence amanhã" : `Vence em ${-dias} dias`;
}

// Mensagem pronta da cobrança. Vencido: pede para combinar o pagamento. A vencer: lembrete.
export function mensagemCobranca(
  loja: string,
  cliente: string,
  fiados: Pick<FiadoLinha, "aberto" | "venda_em" | "vencimento" | "dias">[],
) {
  const nome = cliente.trim().split(/\s+/)[0];
  const ola = nome ? `Olá, ${nome}!` : "Olá!";
  const vencido = fiados.some((f) => f.dias > 0);
  const compra = (f: (typeof fiados)[number]) =>
    `${formatarMoeda(f.aberto)} da compra de ${dataCurta(f.venda_em.slice(0, 10))}, ${f.dias > 0 ? "vencido em" : "com vencimento em"} ${dataCurta(f.vencimento)}`;
  const fecho = vencido ? "Podemos combinar o pagamento?" : "Qualquer dúvida, estamos à disposição.";
  if (fiados.length === 1) {
    const f = fiados[0];
    return vencido
      ? `${ola} Aqui é da ${loja}. Consta um valor de ${compra(f)}. ${fecho}`
      : `${ola} Aqui é da ${loja}. Passando para lembrar do valor de ${compra(f)}. ${fecho}`;
  }
  const total = fiados.reduce((s, f) => s + f.aberto, 0);
  const lista = fiados.map((f) => `- ${compra(f)}`).join("\n");
  return `${ola} Aqui é da ${loja}. ${vencido ? "Constam" : "Passando para lembrar de"} ${formatarMoeda(total)} em compras:\n${lista}\n${fecho}`;
}
