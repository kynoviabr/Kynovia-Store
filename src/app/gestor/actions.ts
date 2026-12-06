"use server";

import { refresh } from "next/cache";
import { mensagemDoErro } from "@/lib/erros";
import type { PreferenciasGestor } from "@/lib/gestor";
import { enviarAvisoTeste } from "@/lib/gestor-push";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Ações do app do gestor. Nenhuma mexe em dados da loja: só nos avisos da própria pessoa.

type Inscricao = { endpoint: string; p256dh: string; auth: string };

export async function inscreverAparelho(inscricao: Inscricao, aparelho: string): Promise<{ erro?: string }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("inscrever_gestor", { p: { ...inscricao, aparelho: aparelho.slice(0, 60) } });
  return error ? { erro: mensagemDoErro(error) } : {};
}

export async function removerAparelho(endpoint: string): Promise<{ erro?: string }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("remover_inscricao_gestor", { p_endpoint: endpoint });
  return error ? { erro: mensagemDoErro(error) } : {};
}

export async function salvarPreferencias(preferencias: Partial<PreferenciasGestor>): Promise<{ erro?: string }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("salvar_preferencias_gestor", { p: preferencias });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return {};
}

export async function enviarTeste(): Promise<{ erro?: string; enviados?: number }> {
  const sessao = await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("inscricoes_teste_gestor");
  if (error) return { erro: mensagemDoErro(error) };
  const inscricoes = (data ?? []) as unknown as Inscricao[];
  if (!inscricoes.length) return { erro: "Ligue os avisos neste celular primeiro." };
  const r = await enviarAvisoTeste(inscricoes, { id: sessao.lojaId, usuarioId: sessao.usuarioId, tenantId: sessao.tenantId });
  if (!r.configurado) return { erro: "Os avisos ainda não estão ligados no servidor da Kynovia." };
  if (!r.enviados) return { erro: "O aviso não chegou ao serviço do celular. Desligue e ligue os avisos de novo." };
  return { enviados: r.enviados };
}
