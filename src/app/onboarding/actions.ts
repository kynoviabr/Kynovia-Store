"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import type { EstadoFormulario } from "@/components/formulario";
import { cnpjValido, cpfValido, UFS } from "@/lib/documentos";
import { somenteDigitos } from "@/lib/formatos";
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

function errosDe(issues: z.core.$ZodIssue[]) {
  const campos: Record<string, string> = {};
  for (const i of issues) campos[String(i.path[0])] ??= i.message;
  return campos;
}

function valoresDe(dados: FormData) {
  const valores: Record<string, string> = {};
  dados.forEach((v, k) => {
    if (typeof v === "string" && !k.startsWith("$")) valores[k] = v;
  });
  return valores;
}

// Etapas só informativas ou que podem ser puladas (1, 3, 4, 6).
export async function avancar(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const etapa = Number(dados.get("etapa"));
  if (![1, 3, 4, 6].includes(etapa)) return { erro: "Etapa inválida." };
  const erro = await marcarConcluida(etapa);
  if (erro) return { erro };
  redirect(`/onboarding?etapa=${etapa + 1}`);
}

const esquemaDados = z
  .object({
    nome: z.string().trim().min(2, "Informe o nome da loja.").max(120),
    tipo_documento: z.enum(["cpf", "cnpj"], { message: "Escolha CPF ou CNPJ." }),
    documento: z.string(),
    telefone: z.string().regex(/^\d{10,11}$/, "Informe o telefone com DDD."),
    cep: z.string().regex(/^\d{8}$/, "Informe o CEP com 8 números."),
    logradouro: z.string().trim().min(2, "Informe a rua."),
    numero: z.string().trim().min(1, "Informe o número ou S/N."),
    complemento: z.string().trim().optional(),
    bairro: z.string().trim().min(2, "Informe o bairro."),
    cidade: z.string().trim().min(2, "Informe a cidade."),
    uf: z.enum(UFS as [string, ...string[]], { message: "Escolha o estado." }),
    logo_path: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    const ok = v.tipo_documento === "cpf" ? cpfValido(v.documento) : cnpjValido(v.documento);
    if (!ok) {
      ctx.addIssue({ code: "custom", path: ["documento"], message: v.tipo_documento === "cpf" ? "CPF inválido." : "CNPJ inválido." });
    }
  });

export async function salvarDadosLoja(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const valores = valoresDe(dados);
  const resultado = esquemaDados.safeParse({
    ...valores,
    documento: somenteDigitos(dados.get("documento")),
    telefone: somenteDigitos(dados.get("telefone")),
    cep: somenteDigitos(dados.get("cep")),
  });
  if (!resultado.success) return { campos: errosDe(resultado.error.issues), valores };

  const supabase = await criarClienteServidor();
  const { data: loja } = await supabase.from("lojas").select("id").maybeSingle();
  if (!loja) return { erro: "Loja não encontrada.", valores };
  const { complemento, logo_path, ...resto } = resultado.data;
  const { error } = await supabase
    .from("lojas")
    .update({ ...resto, complemento: complemento || null, ...(logo_path ? { logo_path } : {}) })
    .eq("id", loja.id);
  if (error) return { erro: "Não foi possível salvar os dados. Tente de novo.", valores };

  const erro = await marcarConcluida(2);
  if (erro) return { erro, valores };
  redirect("/onboarding?etapa=3");
}

const esquemaEmail = z.object({
  remetente_nome: z.string().trim().min(2, "Informe o nome que aparece no e-mail.").max(60),
  email_resposta: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
});

export async function salvarEmail(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const valores = valoresDe(dados);
  const resultado = esquemaEmail.safeParse(valores);
  if (!resultado.success) return { campos: errosDe(resultado.error.issues), valores };

  const supabase = await criarClienteServidor();
  const { data: loja } = await supabase.from("lojas").select("id").maybeSingle();
  if (!loja) return { erro: "Loja não encontrada.", valores };
  const { error } = await supabase.from("lojas").update(resultado.data).eq("id", loja.id);
  if (error) return { erro: "Não foi possível salvar. Tente de novo.", valores };

  const erro = await marcarConcluida(5);
  if (erro) return { erro, valores };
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
