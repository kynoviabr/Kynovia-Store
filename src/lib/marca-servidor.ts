import "server-only";
import { cache } from "react";
import { montarMarca } from "@/lib/marca";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";

// Marca da loja da sessão, uma consulta por acesso (layout, metadados e viewport usam a mesma).
export const carregarMarcaGestor = cache(async () => {
  const sessao = await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("lojas").select("nome, logo_path, cor_marca, cor_destaque").maybeSingle();
  return { sessao, marca: montarMarca(data) };
});

// Marca pelo id da loja, para o manifesto e o ícone (o celular busca sem sessão).
// Só devolve o que já é público: nome, logo e cores.
export async function marcaPorLoja(loja: string | null) {
  if (!loja || !/^[0-9a-f-]{36}$/i.test(loja)) return montarMarca(null);
  const admin = criarClienteAdmin();
  if (!admin) return montarMarca(null);
  const { data } = await admin.rpc("marca_loja", { p_loja: loja });
  return montarMarca((data as { nome: string; logo_path: string | null; cor_marca: string | null; cor_destaque: string | null } | null) ?? null);
}
