"use server";

import { criarClienteServidor } from "@/lib/supabase/server";

// Descadastro pelo link do recibo, sem login. O banco confere o código.
export async function sairDaLista(codigo: string): Promise<{ ok?: boolean; erro?: string }> {
  if (!/^[0-9a-f]{32}$/.test(codigo)) return { erro: "Link inválido." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("descadastrar_email", { p_codigo: codigo });
  if (error) return { erro: "Não foi possível concluir. Tente de novo." };
  if (!data) return { erro: "Link inválido ou vencido." };
  return { ok: true };
}
