import "server-only";
import type { DadosRecibo } from "@/components/recibo";
import type { FormaPagamento, Membro } from "@/lib/pdv";
import { criarClienteServidor } from "@/lib/supabase/server";

// Leituras do PDV feitas no servidor. A RLS decide o que cada papel vê.

export type ResumoCaixa = {
  id: string;
  estado: string;
  aberto_em: string;
  aberto_por: string;
  fundo: number;
  suprimento: number;
  sangria: number;
  troco: number;
  dinheiro: number;
  vendas: number;
  total_vendas: number;
  formas: { id: string; nome: string; tipo: string; valor: number }[];
};

export async function carregarResumoCaixa(id?: string): Promise<{ resumo: ResumoCaixa | null; erro: boolean }> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("resumo_caixa", id ? { p_caixa: id } : {});
  return { resumo: (data as unknown as ResumoCaixa | null) ?? null, erro: Boolean(error) };
}

export async function carregarFormas(): Promise<FormaPagamento[]> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("formas_pagamento").select("id, nome, tipo").eq("ativa", true).order("criada_em");
  return data ?? [];
}

// Vendedores ativos da loja (M6): membros da equipe e pessoas sem login.
export async function carregarVendedores(): Promise<Membro[]> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("vendedores").select("id, nome, usuario_id").eq("ativo", true).order("nome");
  return (data ?? []).map((v) => ({ id: v.id, nome: v.nome, usuario_id: v.usuario_id }));
}

// Nome de cada vendedor, inclusive inativos, para listas e recibos.
export async function carregarNomesVendedores(): Promise<Record<string, string>> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("vendedores").select("id, nome");
  return Object.fromEntries((data ?? []).map((v) => [v.id, v.nome]));
}

export async function carregarLojaRecibo(): Promise<{ loja: DadosRecibo["loja"]; limite: number }> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("lojas")
    .select("nome, tipo_documento, documento, telefone, logradouro, numero, bairro, cidade, uf, limite_desconto")
    .maybeSingle();
  if (!data) return { loja: { nome: "" }, limite: 10 };
  const doc = data.documento
    ? data.tipo_documento === "cnpj"
      ? `CNPJ ${data.documento.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")}`
      : null
    : null;
  return {
    loja: {
      nome: data.nome,
      documento: doc,
      telefone: data.telefone ? data.telefone.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3") : null,
      endereco: [data.logradouro && `${data.logradouro}${data.numero ? `, ${data.numero}` : ""}`, data.bairro, data.cidade && `${data.cidade}/${data.uf ?? ""}`]
        .filter(Boolean)
        .join(" · "),
    },
    limite: Number(data.limite_desconto),
  };
}
