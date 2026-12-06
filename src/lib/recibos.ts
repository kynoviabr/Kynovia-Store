// Recibos (M5): tipos e textos usados no navegador e no servidor. Nada aqui é segredo.

import { siteUrl } from "@/lib/supabase/env";

export type TipoRecibo = "venda" | "troca" | "devolucao";

// O que identifica um recibo: a venda e, no comprovante de devolução, a devolução.
export type AlvoRecibo = { tipo: TipoRecibo; venda: string; devolucao?: string | null };

// Resultado de um envio por e-mail, para a tela mostrar o estado.
export type SituacaoEmail =
  | "enviado"
  | "ja_enviado"
  | "sem_email"
  | "sem_consentimento"
  | "nao_configurado"
  | "limite"
  | "falhou";
export type ResultadoEmail = { situacao: SituacaoEmail; destino?: string; motivo?: string; campo?: boolean };

// Resultado do recibo automático pelo WhatsApp (M19), pela Aura.
export type SituacaoWhatsapp =
  | "enviado"
  | "ja_enviado"
  | "sem_telefone"
  | "sem_consentimento"
  | "nao_conectado"
  | "desligado"
  | "nao_configurado"
  | "falhou";
export type ResultadoWhatsapp = { situacao: SituacaoWhatsapp; destino?: string; motivo?: string };

// Esconde o meio do celular: (11) 9****-1234.
export function mascararTelefone(telefone: string) {
  return telefone.replace(/^(\d{2})(\d)\d+(\d{4})$/, "($1) $2****-$3");
}

// Texto curto do recibo automático. Sem texto: a loja não usa o automático e a tela não mostra nada.
export function textoWhatsapp(r: ResultadoWhatsapp): string | null {
  switch (r.situacao) {
    case "enviado":
      return `Recibo enviado pelo WhatsApp para ${r.destino ?? "o cliente"}.`;
    case "ja_enviado":
      return `Recibo já enviado pelo WhatsApp para ${r.destino ?? "o cliente"}.`;
    case "sem_consentimento":
      return "O cliente não aceitou WhatsApp. Envie pelo botão se ele pedir.";
    case "falhou":
      return `WhatsApp não enviado: ${r.motivo ?? "falha no envio"}.`.replace(/\.\.$/, ".");
    default:
      return null;
  }
}

// Link do recibo digital e o QR Code (SVG) para o recibo impresso.
export type LinkRecibo = { link: string; qr: string };

// Dados que a página pública recebe do banco (public.recibo_publico).
export type ReciboPublico = {
  tipo: TipoRecibo;
  loja: {
    nome: string;
    tipo_documento: "cpf" | "cnpj" | null;
    documento: string | null;
    telefone: string | null;
    email: string | null;
    endereco: string | null;
    prazo_troca: number;
  };
  numero: number;
  criada_em: string;
  estado: "concluida" | "cancelada";
  cancelada_em: string | null;
  cliente: string | null;
  vendedor: string | null;
  pode_sair: boolean;
  itens?: {
    descricao: string;
    quantidade: number;
    preco_unitario?: number;
    desconto?: number;
    total?: number;
    presente?: boolean;
  }[];
  subtotal?: number;
  desconto?: number;
  total?: number;
  troco?: number;
  pagamentos?: { nome: string; valor: number; parcelas: number }[];
  devolucoes?: { registrada_em: string; valor_total: number; itens: { descricao: string; quantidade: number }[] }[];
  devolucao?: {
    registrada_em: string;
    valor_total: number;
    valor_fiado: number;
    valor_credito: number;
    valor_reembolsado: number;
    forma_reembolso: string | null;
    itens: { descricao: string; quantidade: number; estado: "lacrado" | "defeito"; valor: number }[];
  };
};

export const linkDoRecibo = (codigo: string) => `${siteUrl}/r/${codigo}`;

export const numeroVenda = (n: number) => String(n).padStart(6, "0");

export const TITULO_RECIBO: Record<TipoRecibo, string> = {
  venda: "Recibo de venda",
  troca: "Recibo de troca",
  devolucao: "Comprovante de devolução",
};

// "maria@gmail.com" vira "m***@gmail.com", para a tela não expor o e-mail inteiro.
export function mascararEmail(email: string) {
  const [nome, dominio] = email.split("@");
  if (!dominio) return email;
  return `${nome.slice(0, 1)}***@${dominio}`;
}

export function formatarTelefone(telefone: string | null | undefined) {
  if (!telefone) return null;
  return telefone.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
}

export function formatarDocumento(tipo: string | null, documento: string | null) {
  if (!documento) return null;
  if (tipo === "cnpj") return `CNPJ ${documento.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")}`;
  return null;
}

// Celular brasileiro com DDD (10 ou 11 dígitos). Aceita "+55" na frente.
export function lerCelular(texto: string): string | null {
  let digitos = texto.replace(/\D/g, "");
  if (digitos.length >= 12 && digitos.startsWith("55")) digitos = digitos.slice(2);
  return /^\d{10,11}$/.test(digitos) ? digitos : null;
}

export function mensagemWhatsapp(tipo: TipoRecibo, loja: string, link: string, cliente?: string | null) {
  const nome = cliente?.trim().split(/\s+/)[0];
  const ola = nome ? `Olá, ${nome}!` : "Olá!";
  if (tipo === "troca") return `${ola} Aqui está o recibo de troca da ${loja}: ${link}`;
  if (tipo === "devolucao") return `${ola} Aqui está o comprovante da sua devolução na ${loja}: ${link}`;
  return `${ola} Obrigado pela compra na ${loja}. Seu recibo: ${link}`;
}

export function linkWhatsapp(celular: string, texto: string) {
  return `https://wa.me/55${celular}?text=${encodeURIComponent(texto)}`;
}

// Texto curto do estado do e-mail, para a conclusão da venda e a tela da venda.
export function textoEmail(r: ResultadoEmail): string {
  switch (r.situacao) {
    case "enviado":
      return `Recibo enviado para ${r.destino ?? "o cliente"}.`;
    case "ja_enviado":
      return `Recibo já enviado para ${r.destino ?? "o cliente"}.`;
    case "sem_email":
      return "Cliente sem e-mail.";
    case "sem_consentimento":
      return "O cliente não autorizou e-mail. Envie se ele pedir.";
    case "nao_configurado":
      return "O e-mail da loja ainda não está ligado. Use a impressão ou o WhatsApp.";
    case "limite":
      return "Não enviado: limite de e-mails do mês.";
    case "falhou":
      return `Não enviado: ${r.motivo ?? "falha no envio"}.`.replace(/\.\.$/, ".");
  }
}
