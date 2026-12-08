"use server";

import { refresh } from "next/cache";
import { mensagemDoErro } from "@/lib/erros";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Cores da loja no app do gestor. O banco confere que é o dono e o formato #rrggbb.
export async function salvarCoresLoja(cor: string, destaque: string): Promise<{ erro?: string }> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono muda as cores da loja." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("salvar_marca_loja", { p_cor: cor, p_destaque: destaque });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return {};
}
