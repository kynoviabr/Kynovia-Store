import "server-only";
import { cache } from "react";
import { montarMarca } from "@/lib/marca";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";

// Marca da loja da sessão, uma consulta por acesso (sistema completo e app do gestor).
// "versao" muda a cada vez que a loja é salva (logo ou cores): entra no endereço do ícone,
// para o celular e o navegador buscarem a imagem nova em vez da guardada.
export const carregarMarcaLoja = cache(async () => {
  const sessao = await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("lojas").select("nome, logo_path, cor_marca, cor_destaque, atualizada_em").maybeSingle();
  const instante = data?.atualizada_em ? Date.parse(data.atualizada_em) : NaN;
  return { sessao, marca: montarMarca(data), versao: Number.isFinite(instante) ? instante.toString(36) : "0" };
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
