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
  fiado_aberto: number;
  fiado_vencido: boolean;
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
  outro: "Outro",
};
