import "server-only";

// Envio pela API da Resend, sempre no servidor. A chave fica em RESEND_API_KEY e o
// endereço de envio em RESEND_FROM (subdomínio de envio da Kynovia). Sem as duas, nada sai.

export const emailConfigurado = () => Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);

export type MensagemEmail = {
  nomeRemetente: string;
  para: string;
  responderPara?: string | null;
  assunto: string;
  html: string;
  texto: string;
  cabecalhos?: Record<string, string>;
};

// Devolve o id da Resend quando aceito, ou o motivo da falha. Nunca lança erro.
export async function enviarPelaResend(m: MensagemEmail): Promise<{ id?: string; erro?: string }> {
  const chave = process.env.RESEND_API_KEY;
  const remetente = process.env.RESEND_FROM;
  if (!chave || !remetente) return { erro: "O e-mail da loja ainda não está ligado" };
  // O nome aparece entre aspas no remetente; tira o que quebraria o cabeçalho.
  const nome = m.nomeRemetente.replace(/["<>\r\n]/g, "").trim() || "Loja";
  try {
    const resposta = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `"${nome}" <${remetente}>`,
        to: [m.para],
        reply_to: m.responderPara ?? undefined,
        subject: m.assunto,
        html: m.html,
        text: m.texto,
        headers: m.cabecalhos,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const corpo = (await resposta.json().catch(() => ({}))) as { id?: string; message?: string };
    if (resposta.ok && corpo.id) return { id: corpo.id };
    return { erro: corpo.message ? `a Resend recusou (${corpo.message.slice(0, 120)})` : `a Resend recusou (erro ${resposta.status})` };
  } catch {
    return { erro: "sem resposta da Resend" };
  }
}
