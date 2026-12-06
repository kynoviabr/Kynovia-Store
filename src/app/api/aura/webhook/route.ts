import { createHmac, timingSafeEqual } from "node:crypto";
import { ligarContato } from "@/lib/aura";
import { criarClienteAdmin } from "@/lib/supabase/admin";

// Avisos da Aura IA (M19): situação das mensagens, contato novo e pedido para sair.
// A Aura assina o corpo com HMAC-SHA256 (hex) no cabeçalho X-Aura-Signature. Sem assinatura válida, recusa.
// A Aura não manda horário assinado; a repetição é barrada pelo id do aviso, guardado no banco.
// Configuração: AURA_WEBHOOK_SECRET e SUPABASE_SECRET_KEY nas variáveis do servidor.

function assinaturaValida(segredo: string, corpo: string, cabecalho: string) {
  const esperado = createHmac("sha256", segredo).update(corpo).digest();
  const recebido = Buffer.from(cabecalho.trim().replace(/^sha256=/, ""), "hex");
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}

export async function POST(request: Request) {
  const segredo = process.env.AURA_WEBHOOK_SECRET;
  const admin = criarClienteAdmin();
  if (!segredo || !admin) return new Response("Webhook não configurado.", { status: 503 });

  const corpo = await request.text();
  const cabecalho = request.headers.get("x-aura-signature");
  if (!cabecalho) return new Response("Assinatura ausente.", { status: 400 });
  if (!assinaturaValida(segredo, corpo, cabecalho)) return new Response("Assinatura inválida.", { status: 401 });

  let evento: { id?: unknown; type?: unknown };
  try {
    evento = JSON.parse(corpo);
  } catch {
    return new Response("Corpo inválido.", { status: 400 });
  }
  if (typeof evento.id !== "string" || typeof evento.type !== "string") return new Response("ok");

  const { data, error } = await admin.rpc("webhook_aura", { p: evento as never });
  // Erro do banco: a Aura tenta de novo mais tarde.
  if (error) return new Response("Falha ao registrar.", { status: 500 });

  // Contato novo com telefone de cliente: diz à Aura quem é. Se falhar, a conversa segue sem o vínculo.
  const ligar = (data as { ligar?: { contato: string; cliente: string; nome: string } } | null)?.ligar;
  if (ligar) await ligarContato(ligar.contato, ligar.cliente, ligar.nome);
  return new Response("ok");
}
