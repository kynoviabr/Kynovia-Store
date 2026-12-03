import "server-only";
import QRCode from "qrcode";
import { montarEmailRecibo } from "@/lib/email/recibo";
import { emailConfigurado, enviarPelaResend } from "@/lib/email/resend";
import { mensagemDoErro } from "@/lib/erros";
import { linkDoRecibo, mascararEmail, type AlvoRecibo, type LinkRecibo, type ReciboPublico, type ResultadoEmail } from "@/lib/recibos";
import type { criarClienteServidor } from "@/lib/supabase/server";

// Recibos (M5) no servidor: link, QR Code e envio por e-mail. Tudo pela sessão do usuário,
// então o banco confere papel, loja, consentimento e limite.

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;

const UUID = /^[0-9a-f-]{36}$/i;
export const alvoValido = (a: AlvoRecibo) =>
  ["venda", "troca", "devolucao"].includes(a.tipo) && UUID.test(a.venda) && (a.tipo !== "devolucao" || UUID.test(a.devolucao ?? ""));

export async function qrDoLink(link: string) {
  return QRCode.toString(link, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
}

export async function obterLink(supabase: Cliente, alvo: AlvoRecibo): Promise<{ codigo?: string; erro?: string }> {
  const { data, error } = await supabase.rpc("link_recibo", {
    p_tipo: alvo.tipo,
    p_venda: alvo.venda,
    p_devolucao: (alvo.devolucao ?? undefined) as string,
  });
  if (error || !data) return { erro: mensagemDoErro(error) };
  return { codigo: data };
}

export async function obterLinkComQr(supabase: Cliente, alvo: AlvoRecibo): Promise<LinkRecibo | null> {
  const { codigo } = await obterLink(supabase, alvo);
  if (!codigo) return null;
  const link = linkDoRecibo(codigo);
  return { link, qr: await qrDoLink(link) };
}

// Envia o recibo por e-mail. Automático: só com e-mail e consentimento do cliente, uma vez por venda.
// Manual: para o e-mail do cliente ou o digitado. Nunca lança erro; devolve o estado para a tela.
export async function enviarReciboPorEmail(
  supabase: Cliente,
  alvo: AlvoRecibo,
  opcoes: { destinatario?: string; automatico?: boolean } = {},
): Promise<ResultadoEmail> {
  const { data, error } = await supabase.rpc("preparar_email", {
    p: {
      tipo: alvo.tipo === "venda" ? "recibo" : alvo.tipo,
      venda_id: alvo.venda,
      devolucao_id: alvo.devolucao ?? null,
      destinatario: opcoes.destinatario ?? null,
      automatico: Boolean(opcoes.automatico),
      configurado: emailConfigurado(),
    },
  });
  if (error) return { situacao: "falhou", motivo: mensagemDoErro(error).replace(/\.$/, ""), campo: error.hint === "email_invalido" };
  const prep = data as { enviar: boolean; situacao?: ResultadoEmail["situacao"]; id?: string; destinatario?: string; loja?: { nome: string; email_resposta: string | null } };
  if (!prep.enviar || !prep.id || !prep.destinatario || !prep.loja) {
    return { situacao: prep.situacao ?? "falhou", destino: prep.destinatario ? mascararEmail(prep.destinatario) : undefined };
  }

  let resultado: { id?: string; erro?: string };
  try {
    const { codigo, erro } = await obterLink(supabase, alvo);
    const { data: dados } = codigo ? await supabase.rpc("recibo_publico", { p_codigo: codigo }) : { data: null };
    if (!codigo || !dados) {
      resultado = { erro: erro ?? "recibo não encontrado" };
    } else {
      const link = linkDoRecibo(codigo);
      const sair = `${link}/sair`;
      const email = montarEmailRecibo(dados as unknown as ReciboPublico, link, sair);
      resultado = await enviarPelaResend({
        nomeRemetente: prep.loja.nome,
        para: prep.destinatario,
        responderPara: prep.loja.email_resposta,
        assunto: email.assunto,
        html: email.html,
        texto: email.texto,
        cabecalhos: { "List-Unsubscribe": `<${sair}>` },
      });
    }
  } catch {
    resultado = { erro: "falha ao montar o e-mail" };
  }

  await supabase.rpc("concluir_email", { p_id: prep.id, p_resend_id: resultado.id ?? "", p_erro: resultado.erro ?? "" });
  return resultado.id
    ? { situacao: "enviado", destino: mascararEmail(prep.destinatario) }
    : { situacao: "falhou", destino: mascararEmail(prep.destinatario), motivo: resultado.erro };
}
