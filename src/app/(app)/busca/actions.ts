"use server";

import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Busca global (docs/ux/modernizacao-ux-cx.md, Fase 2, item 8): produto, cliente e venda numa chamada.
// O banco aplica o RLS de cada tabela; o papel só decide para onde cada resultado leva.

export type ResultadoBusca = {
  produtos: { id: string; nome: string; detalhe: string; href: string }[];
  clientes: { id: string; nome: string; detalhe: string; href: string }[];
  vendas: { id: string; numero: number; detalhe: string; href: string }[];
};

const VAZIO: ResultadoBusca = { produtos: [], clientes: [], vendas: [] };

export async function buscarTudo(entrada: string): Promise<ResultadoBusca> {
  const termo = entrada.trim().slice(0, 100);
  // Número de venda vale com um dígito; texto precisa de pelo menos dois.
  if (termo.length < 2 && !/^\d$/.test(termo)) return VAZIO;
  const sessao = await exigirLoja();
  const gestao = sessao.papel !== "caixa";
  const supabase = await criarClienteServidor();
  const numero = /^\d{1,9}$/.test(termo.replace(/^#/, "")) ? Number(termo.replace(/^#/, "")) : null;

  const [produtos, clientes, vendas] = await Promise.all([
    supabase.rpc("buscar_catalogo", { p_termo: termo, p_situacao: "ativos", p_limite: 5, p_inicio: 0 }),
    supabase.rpc("buscar_clientes", { p_termo: termo, p_limite: 5 }),
    numero === null
      ? Promise.resolve({ data: [] as { id: string; numero: number; total: number; estado: string; criada_em: string }[] })
      : supabase.from("vendas").select("id, numero, total, estado, criada_em").eq("numero", numero).limit(3),
  ]);

  const moeda = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
  const data = (v: string) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" }).format(new Date(v));

  return {
    produtos: (produtos.data ?? []).map((p) => ({
      id: p.id,
      nome: p.nome,
      detalhe: [p.marca, p.preco_min ? moeda(Number(p.preco_min)) : null].filter(Boolean).join(" · "),
      href: gestao ? (p.tipo === "kit" ? `/produtos/kits/${p.id}` : `/produtos/${p.id}`) : `/vitrine?q=${encodeURIComponent(p.nome)}`,
    })),
    clientes: (clientes.data ?? []).map((c) => ({
      id: c.id,
      nome: c.nome,
      detalhe: [c.telefone, Number(c.fiado_aberto) > 0 ? `fiado ${moeda(Number(c.fiado_aberto))}` : null].filter(Boolean).join(" · "),
      href: `/clientes/${c.id}`,
    })),
    vendas: (vendas.data ?? []).map((v) => ({
      id: v.id,
      numero: v.numero,
      detalhe: [data(v.criada_em), moeda(Number(v.total)), v.estado === "cancelada" ? "cancelada" : null].filter(Boolean).join(" · "),
      href: `/vendas/${v.id}`,
    })),
  };
}
