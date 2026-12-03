import "server-only";
import { siteUrl } from "@/lib/supabase/env";
import { NOMES_PAPEL } from "@/lib/formatos";
import type { criarClienteServidor } from "@/lib/supabase/server";
import { emailConfigurado, enviarPelaResend } from "./resend";

// Envio do e-mail de convite pela Resend, sempre no servidor.
// Sem RESEND_API_KEY e RESEND_FROM, não envia e a tela mostra o link para o dono copiar.
// Com a sessão da loja (registro), o envio fica em envios_email, como os recibos (M5).
// O convite do primeiro dono, feito pela tela /plataforma, não tem loja na sessão e não é registrado.

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;

export function linkDoConvite(token: string) {
  return `${siteUrl}/convite/${token}`;
}

export async function enviarEmailConvite(
  params: {
    para: string;
    token: string;
    papel: string;
    nomeLoja: string;
    emailResposta?: string | null;
  },
  registro?: Cliente,
): Promise<{ enviado: boolean; link: string }> {
  const link = linkDoConvite(params.token);
  if (!emailConfigurado()) return { enviado: false, link };

  // Reserva o registro (e confere o limite do mês) antes de chamar a Resend.
  let idEnvio: string | undefined;
  if (registro) {
    const { data } = await registro.rpc("preparar_email", { p: { tipo: "convite", destinatario: params.para, configurado: true } });
    const prep = data as { enviar?: boolean; id?: string } | null;
    if (!prep?.enviar) return { enviado: false, link };
    idEnvio = prep.id;
  }

  const papel = NOMES_PAPEL[params.papel] ?? params.papel;
  const texto = [
    `Você foi convidado para a equipe da ${params.nomeLoja} como ${papel}.`,
    "",
    `Para aceitar, abra o link abaixo e entre com este mesmo e-mail (${params.para}):`,
    link,
    "",
    "O convite vale por 7 dias.",
  ].join("\n");
  const resultado = await enviarPelaResend({
    nomeRemetente: params.nomeLoja,
    para: params.para,
    responderPara: params.emailResposta,
    assunto: `Convite para a equipe da ${params.nomeLoja}`,
    texto,
    html: `<p>${texto
      .split("\n")
      .map((l) => l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"))
      .join("<br>")}</p>`,
  });

  if (registro && idEnvio) {
    await registro.rpc("concluir_email", { p_id: idEnvio, p_resend_id: resultado.id ?? "", p_erro: resultado.erro ?? "" });
  }
  return { enviado: Boolean(resultado.id), link };
}
