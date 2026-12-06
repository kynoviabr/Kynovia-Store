// Tipos e contas do PDV (M4). O banco refaz todas as contas na finalização.

export type ItemBusca = {
  id: string;
  produto: string;
  marca: string | null;
  variacao: string;
  ean: string | null;
  codigo: string;
  preco: number;
  kit: boolean;
  saldo: number;
  saldo_outros: number;
  exato: boolean;
};

export type ClienteBusca = {
  id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  cpf: string | null;
  aceita_email: boolean;
  aceita_whatsapp: boolean;
  fiado_aberto: number;
  fiado_vencido: boolean;
  credito: number;
};

export type FormaPagamento = { id: string; nome: string; tipo: string };
// Vendedor do cadastro (M6). usuario_id é o login, quando o vendedor tem acesso.
export type Membro = { id: string; nome: string; usuario_id: string | null };

export const centavos = (v: number) => Math.round(v * 100) / 100;

// Lê "10%", "5,00" ou "R$ 5" e devolve o valor em reais sobre a base.
export function lerDesconto(texto: string, base: number): number | null {
  const limpo = texto.trim();
  if (!limpo) return 0;
  const pct = /%\s*$/.test(limpo);
  const numero = Number(limpo.replace(/[R$%\s]/g, "").replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(numero) || numero < 0) return null;
  const valor = pct ? (base * numero) / 100 : numero;
  return valor > base ? null : centavos(valor);
}

// Lê "1.234,56", "1234.56" ou "R$ 10" como número.
export function lerValor(texto: string): number | null {
  const limpo = texto.replace(/[R$\s]/g, "");
  if (!limpo) return null;
  const normal = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const n = Number(normal);
  return Number.isFinite(n) ? centavos(n) : null;
}

export const valorParaCampo = (v: number) => v.toFixed(2).replace(".", ",");

export const NOMES_FORMA: Record<string, string> = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  debito: "Débito",
  credito: "Crédito",
  fiado: "Fiado",
  credito_loja: "Crédito da loja",
  outro: "Outro",
};

// Troca e devolução (M9).
export type ItemTroca = {
  item_id: number;
  descricao: string;
  codigo: string | null;
  kit: boolean;
  quantidade: number;
  devolvido: number;
  disponivel: number;
  valor_unitario: number;
};

export type DetalheTroca = {
  id: string;
  numero: number;
  criada_em: string;
  total: number;
  estado: string;
  dias: number;
  prazo: number;
  fora_prazo: boolean;
  cliente: { id: string; nome: string; telefone: string | null; email: string | null } | null;
  fiado_aberto: number;
  itens: ItemTroca[];
};

export type ResultadoDevolucao = {
  id: string;
  valor: number;
  fiado: number;
  credito: number;
  reembolso: number;
  cliente_id: string | null;
  saldo_credito?: number;
};
