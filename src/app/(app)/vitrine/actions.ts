"use server";

import { mensagemDoErro } from "@/lib/erros";
import type { ItemBusca } from "@/lib/pdv";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { normalizarCarrinho, type CartaoVitrine, type Carrinho, type FiltrosVitrine, type PaginaVitrine, type VendaEsperando } from "@/lib/vitrine";
import { urlsDasFotos } from "../produtos/dados";

// Vitrine (M4). A lista e o carrinho passam por funções do banco, que conferem papel, caixa e estoque.

type Bruto = Omit<CartaoVitrine, "foto"> & { foto_path: string | null };

export async function carregarPagina(filtros: FiltrosVitrine, pagina: number): Promise<PaginaVitrine & { erro?: string }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const p = {
    ...filtros,
    q: filtros.q.trim().slice(0, 100),
    estoque: filtros.estoque || undefined,
  };
  const { data, error } = await supabase.rpc("vitrine", { p, p_pagina: Math.max(0, Math.floor(pagina)) });
  if (error) return { itens: [], total: 0, tem_mais: false, erro: mensagemDoErro(error) };
  const r = data as unknown as { itens: Bruto[]; total: number; tem_mais: boolean };
  const fotos = await urlsDasFotos(r.itens.map((i) => i.foto_path));
  return {
    total: Number(r.total),
    tem_mais: Boolean(r.tem_mais),
    itens: r.itens.map(({ foto_path, ...i }) => ({
      ...i,
      foto: foto_path ? (fotos[foto_path] ?? null) : null,
      tamanhos: i.tamanhos.map((t) => ({ ...t, preco: Number(t.preco), volume: t.volume === null ? null : Number(t.volume) })),
    })),
  };
}

type ResultadoCarrinho = { carrinho?: Carrinho | null; erro?: string };

export async function incluirNaVenda(variacao: string): Promise<ResultadoCarrinho> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("carrinho_incluir", { p_variacao: variacao, p_quantidade: 1 });
  if (error) return { erro: mensagemDoErro(error) };
  return { carrinho: normalizarCarrinho(data) };
}

export async function alterarItem(item: number, quantidade: number): Promise<ResultadoCarrinho> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("carrinho_alterar", { p_item: item, p_quantidade: quantidade });
  if (error) return { erro: mensagemDoErro(error) };
  const c = normalizarCarrinho(data);
  return { carrinho: c && c.itens.length ? c : null };
}

export async function limparCarrinho(): Promise<{ erro?: string }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("carrinho_limpar");
  return error ? { erro: mensagemDoErro(error) } : {};
}

export async function mandarParaCaixa(referencia: string): Promise<{ erro?: string }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("carrinho_enviar", { p_referencia: referencia.trim().slice(0, 60) });
  return error ? { erro: mensagemDoErro(error) } : {};
}

// PDV: vendas esperando, abrir uma e descartar.
export async function vendasEsperando(): Promise<VendaEsperando[]> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.rpc("carrinhos_enviados");
  return ((data ?? []) as unknown as VendaEsperando[]).map((v) => ({ ...v, resumo: normalizarCarrinho(v.resumo) as Carrinho }));
}

export type CarrinhoPdv = {
  id: string;
  vendedor_id: string | null;
  referencia: string | null;
  itens: (ItemBusca & { quantidade: number })[];
};

export async function abrirCarrinho(id: string): Promise<{ carrinho?: CarrinhoPdv; erro?: string }> {
  await exigirLoja();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { erro: "Esta venda não está mais disponível." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("carrinho_puxar", { p_carrinho: id });
  if (error) return { erro: mensagemDoErro(error) };
  const c = data as unknown as CarrinhoPdv;
  return {
    carrinho: {
      ...c,
      itens: c.itens.map((i) => ({ ...i, preco: Number(i.preco), saldo: Number(i.saldo), saldo_outros: 0, quantidade: Number(i.quantidade) })),
    },
  };
}

export async function descartarCarrinho(id: string): Promise<{ erro?: string }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("carrinho_descartar", { p_carrinho: id });
  return error ? { erro: mensagemDoErro(error) } : {};
}
