"use server";

import { criarClienteServidor } from "@/lib/supabase/server";

// Aviso de vendas (docs/modulos/m8-aviso-vendas.md). O banco tira loja e papel da sessão;
// o caixa recebe só as vendas dos colegas e sem valores.

export type VendaRecente = { id: string; numero: number; vendedor: string | null; criada_em: string; nova: boolean; valor?: number };
export type VendasRecentes = { hoje: { quantidade: number; total?: number }; vendas: VendaRecente[] };

// Chamada a cada minuto: só o número. Em erro devolve null e o ícone mantém o último número.
export async function contarVendasNovas(): Promise<number | null> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("vendas_novas");
  if (error || !data) return null;
  return Number((data as { novas: number }).novas) || 0;
}

// Ao abrir o cifrão: lê a lista (com as novas marcadas) e depois grava a última olhada.
export async function abrirVendas(): Promise<VendasRecentes | null> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("vendas_recentes");
  if (error || !data) return null;
  await supabase.rpc("marcar_vendas_vistas");
  return data as unknown as VendasRecentes;
}
