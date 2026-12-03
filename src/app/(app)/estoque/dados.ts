import "server-only";
import type { Local } from "@/lib/estoque";
import { criarClienteServidor } from "@/lib/supabase/server";

// Leituras do estoque feitas no servidor. A RLS decide o que cada papel vê.

export async function carregarLocais(): Promise<{ locais: Local[]; erro: boolean }> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("locais_estoque")
    .select("id, nome, vende, padrao, ativo")
    .order("padrao", { ascending: false })
    .order("nome");
  return { locais: data ?? [], erro: Boolean(error) };
}

// Nome de quem fez, a partir da equipe da loja (auth.users não é exposto).
export async function carregarNomesEquipe(): Promise<Record<string, string>> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("usuarios_loja").select("usuario_id, nome, email");
  return Object.fromEntries((data ?? []).map((u) => [u.usuario_id, u.nome || u.email]));
}

export async function urlsDasFotosPerda(caminhos: (string | null)[]) {
  const validos = [...new Set(caminhos.filter((c): c is string => Boolean(c)))];
  if (!validos.length) return {} as Record<string, string>;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.storage.from("perdas").createSignedUrls(validos, 3600);
  const mapa: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) mapa[item.path] = item.signedUrl;
  return mapa;
}
