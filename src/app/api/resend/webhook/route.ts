import { createHmac, timingSafeEqual } from "node:crypto";
import { criarClienteAdmin } from "@/lib/supabase/admin";

// Webhook da Resend (M5): atualiza o estado de cada e-mail (entregue, devolvido, spam...).
// A Resend assina pelo padrão Svix. Sem assinatura válida e recente, a chamada é recusada.
// Configuração: RESEND_WEBHOOK_SECRET (whsec_...) e SUPABASE_SECRET_KEY nas variáveis do servidor.

const TOLERANCIA_SEGUNDOS = 5 * 60;

function assinaturaValida(segredo: string, id: string, quando: string, corpo: string, cabecalho: string) {
  const chave = Buffer.from(segredo.replace(/^whsec_/, ""), "base64");
  const esperado = createHmac("sha256", chave).update(`${id}.${quando}.${corpo}`).digest();
  return cabecalho.split(" ").some((parte) => {
    const [versao, assinatura] = parte.split(",");
    if (versao !== "v1" || !assinatura) return false;
    const recebido = Buffer.from(assinatura, "base64");
    return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
  });
}

export async function POST(request: Request) {
  const segredo = process.env.RESEND_WEBHOOK_SECRET;
  const admin = criarClienteAdmin();
  if (!segredo || !admin) return new Response("Webhook não configurado.", { status: 503 });

  const corpo = await request.text();
  const id = request.headers.get("svix-id");
  const quando = request.headers.get("svix-timestamp");
  const cabecalho = request.headers.get("svix-signature");
  if (!id || !quando || !cabecalho || !/^\d+$/.test(quando)) return new Response("Assinatura ausente.", { status: 400 });
  if (Math.abs(Date.now() / 1000 - Number(quando)) > TOLERANCIA_SEGUNDOS) return new Response("Assinatura vencida.", { status: 400 });
  if (!assinaturaValida(segredo, id, quando, corpo, cabecalho)) return new Response("Assinatura inválida.", { status: 401 });

  let evento: { type?: string; data?: { email_id?: string } };
  try {
    evento = JSON.parse(corpo);
  } catch {
    return new Response("Corpo inválido.", { status: 400 });
  }
  if (!evento.type || !evento.data?.email_id) return new Response("ok");

  const { error } = await admin.rpc("webhook_email", { p_resend_id: evento.data.email_id, p_evento: evento.type });
  // Erro do banco: a Resend tenta de novo mais tarde.
  if (error) return new Response("Falha ao registrar.", { status: 500 });
  return new Response("ok");
}
