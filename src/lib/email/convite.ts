import "server-only";
import { siteUrl } from "@/lib/supabase/env";
import { NOMES_PAPEL } from "@/lib/formatos";

// Envio do e-mail de convite pela Resend, sempre no servidor.
// Sem RESEND_API_KEY (conta da Kynovia ainda não definida), não envia e a tela
// mostra o link para o dono copiar.
// Pendente (módulo de e-mail): gravar cada envio com tenant, destinatário, tipo,
// status e id da Resend, e receber os webhooks de entrega.

export function linkDoConvite(token: string) {
  return `${siteUrl}/convite/${token}`;
}

export async function enviarEmailConvite(params: {
  para: string;
  token: string;
  papel: string;
  nomeLoja: string;
  emailResposta?: string | null;
}): Promise<{ enviado: boolean; link: string }> {
  const link = linkDoConvite(params.token);
  const chave = process.env.RESEND_API_KEY;
  const remetente = process.env.RESEND_FROM;
  if (!chave || !remetente) return { enviado: false, link };

  const papel = NOMES_PAPEL[params.papel] ?? params.papel;
  const resposta = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `${params.nomeLoja} <${remetente}>`,
      to: [params.para],
      reply_to: params.emailResposta ?? undefined,
      subject: `Convite para a equipe da ${params.nomeLoja}`,
      text: [
        `Você foi convidado para a equipe da ${params.nomeLoja} como ${papel}.`,
        "",
        `Para aceitar, abra o link abaixo e entre com este mesmo e-mail (${params.para}):`,
        link,
        "",
        "O convite vale por 7 dias.",
      ].join("\n"),
    }),
  });

  return { enviado: resposta.ok, link };
}
