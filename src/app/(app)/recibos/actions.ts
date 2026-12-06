"use server";

import type { AlvoRecibo, LinkRecibo, ResultadoEmail, ResultadoWhatsapp } from "@/lib/recibos";
import { alvoValido, enviarReciboPorEmail, enviarReciboPorWhatsapp, obterLinkComQr } from "@/lib/recibos-servidor";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Ações de recibo (M5) usadas pelo PDV, pela tela da venda e pela troca.

export async function enviarReciboEmail(alvo: AlvoRecibo, destinatario?: string): Promise<ResultadoEmail> {
  await exigirLoja();
  if (!alvoValido(alvo)) return { situacao: "falhou", motivo: "recibo inválido" };
  const email = destinatario?.trim().slice(0, 254);
  const supabase = await criarClienteServidor();
  return enviarReciboPorEmail(supabase, alvo, { destinatario: email || undefined });
}

// Chamado pela conclusão da venda logo que ela aparece. O banco garante que sai uma vez só.
export async function enviarReciboAutomatico(venda: string): Promise<ResultadoEmail> {
  await exigirLoja();
  const alvo: AlvoRecibo = { tipo: "venda", venda };
  if (!alvoValido(alvo)) return { situacao: "falhou", motivo: "recibo inválido" };
  const supabase = await criarClienteServidor();
  return enviarReciboPorEmail(supabase, alvo, { automatico: true });
}

// Recibo automático pelo WhatsApp (M19). Chamado pela conclusão da venda e pelo "Tentar de novo".
// O banco garante que sai uma vez só e confere loja, consentimento e o número conectado.
export async function enviarReciboWhatsapp(venda: string): Promise<ResultadoWhatsapp> {
  const sessao = await exigirLoja();
  if (!alvoValido({ tipo: "venda", venda })) return { situacao: "falhou", motivo: "recibo inválido" };
  const supabase = await criarClienteServidor();
  return enviarReciboPorWhatsapp(supabase, sessao.lojaId, venda);
}

export async function registrarWhatsapp(alvo: AlvoRecibo): Promise<void> {
  await exigirLoja();
  if (!alvoValido(alvo)) return;
  const supabase = await criarClienteServidor();
  await supabase.rpc("registrar_whatsapp", {
    p_tipo: alvo.tipo,
    p_venda: alvo.venda,
    p_devolucao: (alvo.devolucao ?? undefined) as string,
  });
}

export async function linkDoReciboComQr(alvo: AlvoRecibo): Promise<LinkRecibo | null> {
  await exigirLoja();
  if (!alvoValido(alvo)) return null;
  const supabase = await criarClienteServidor();
  return obterLinkComQr(supabase, alvo);
}
