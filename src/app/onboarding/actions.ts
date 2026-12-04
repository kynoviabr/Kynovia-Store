"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import type { EstadoFormulario } from "@/components/formulario";
import { gravarDadosLoja, gravarEmailLoja, valoresDe } from "@/lib/dados-loja";
import { criarClienteServidor } from "@/lib/supabase/server";

// Cada etapa salva ao avançar. Voltar nunca apaga dados: só lemos e mostramos.

async function marcarConcluida(etapa: number) {
  const supabase = await criarClienteServidor();
  const { data: loja } = await supabase.from("lojas").select("id, etapa_concluida").maybeSingle();
  if (!loja) return "Loja não encontrada.";
  if (loja.etapa_concluida < etapa) {
    const { error } = await supabase.from("lojas").update({ etapa_concluida: etapa }).eq("id", loja.id);
    if (error) return "Não foi possível salvar. Tente de novo.";
  }
  return null;
}

// Etapas só informativas ou que podem ser puladas (1, 3, 4, 6).
export async function avancar(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const etapa = Number(dados.get("etapa"));
  if (![1, 3, 4, 6].includes(etapa)) return { erro: "Etapa inválida." };
  const erro = await marcarConcluida(etapa);
  if (erro) return { erro };
  redirect(`/onboarding?etapa=${etapa + 1}`);
}

export async function salvarDadosLoja(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const falha = await gravarDadosLoja(dados);
  if (falha) return falha;
  const erro = await marcarConcluida(2);
  if (erro) return { erro, valores: valoresDe(dados) };
  redirect("/onboarding?etapa=3");
}

export async function salvarEmail(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const falha = await gravarEmailLoja(dados);
  if (falha) return falha;
  const erro = await marcarConcluida(5);
  if (erro) return { erro, valores: valoresDe(dados) };
  redirect("/onboarding?etapa=6");
}

// Etapa 7: liga e desliga categorias da lista padrão.
export async function salvarCategorias(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const ativas = new Set(dados.getAll("ativa").map(String));
  const todas = dados.getAll("categoria").map(String);
  const supabase = await criarClienteServidor();

  const ligar = todas.filter((id) => ativas.has(id));
  const desligar = todas.filter((id) => !ativas.has(id));
  if (!ligar.length) return { erro: "Deixe pelo menos uma categoria ativa." };

  const [a, b] = await Promise.all([
    supabase.from("categorias_despesa").update({ ativa: true }).in("id", ligar),
    desligar.length ? supabase.from("categorias_despesa").update({ ativa: false }).in("id", desligar) : Promise.resolve({ error: null }),
  ]);
  if (a.error || b.error) return { erro: "Não foi possível salvar as categorias. Tente de novo." };

  const erro = await marcarConcluida(7);
  if (erro) return { erro };
  redirect("/onboarding?etapa=8");
}

export async function adicionarCategoria(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const nome = String(dados.get("nome") ?? "").trim();
  if (nome.length < 2) return { campos: { nome: "Informe o nome da categoria." }, valores: { nome } };

  const supabase = await criarClienteServidor();
  const { data: loja } = await supabase.from("lojas").select("id, tenant_id").maybeSingle();
  if (!loja) return { erro: "Loja não encontrada." };
  // tenant_id e loja_id vêm da própria loja lida pela RLS; o banco confere de novo.
  const { error } = await supabase.from("categorias_despesa").insert({ nome, tenant_id: loja.tenant_id, loja_id: loja.id });
  if (error?.code === "23505") return { campos: { nome: "Já existe uma categoria com este nome." }, valores: { nome } };
  if (error) return { erro: "Não foi possível adicionar. Tente de novo.", valores: { nome } };
  refresh();
  return { sucesso: `Categoria “${nome}” adicionada.` };
}

export async function ativarLoja(estado: EstadoFormulario): Promise<EstadoFormulario> {
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("ativar_loja");
  if (error) return { ...estado, erro: error.message || "Não foi possível ativar a loja." };
  redirect("/inicio");
}
