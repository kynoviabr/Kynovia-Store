import "server-only";
import { numeroParaCampo, volumeParaCampo } from "@/lib/catalogo";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { ProdutoInicial } from "./formulario-produto";

// Leituras do catálogo feitas no servidor. A RLS decide o que cada papel vê.

export async function carregarMarcas() {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("marcas").select("id, nome, ativo").order("nome");
  return { marcas: data ?? [], erro: Boolean(error) };
}

// Fotos ficam em bucket privado: o link assinado vale por 1 hora.
export async function urlsDasFotos(caminhos: (string | null)[]) {
  const validos = [...new Set(caminhos.filter((c): c is string => Boolean(c)))];
  if (!validos.length) return {} as Record<string, string>;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.storage.from("produtos").createSignedUrls(validos, 3600);
  const mapa: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) mapa[item.path] = item.signedUrl;
  return mapa;
}

export async function carregarProduto(id: string) {
  const supabase = await criarClienteServidor();
  const { data: produto, error } = await supabase
    .from("produtos")
    .select("id, nome, tipo, concentracao, genero, descricao, foto_path, ativo, marcas(nome), variacoes(id, volume, unidade, ean, codigo, preco_venda, ativo, variacoes_custo(custo))")
    .eq("id", id)
    .maybeSingle();
  if (error) return { erro: true as const };
  if (!produto) return { naoEncontrado: true as const };

  const variacoes = [...produto.variacoes].sort((a, b) => (a.volume ?? Infinity) - (b.volume ?? Infinity));
  const inicial: ProdutoInicial = {
    id: produto.id,
    novo: false,
    marca: produto.marcas?.nome ?? "",
    nome: produto.nome,
    tipo: produto.tipo,
    concentracao: produto.concentracao ?? "",
    genero: produto.genero ?? "",
    descricao: produto.descricao ?? "",
    foto_path: produto.foto_path ?? "",
    ativo: produto.ativo,
    variacoes: variacoes.map((v) => ({
      chave: v.id,
      id: v.id,
      volume: volumeParaCampo(v.volume),
      unidade: v.unidade,
      ean: v.ean ?? "",
      codigo: v.codigo,
      preco_venda: numeroParaCampo(v.preco_venda),
      custo: numeroParaCampo(v.variacoes_custo?.custo),
      ativo: v.ativo,
    })),
  };

  const { data: historico } = await supabase
    .from("historico_precos")
    .select("id, campo, valor_anterior, valor_novo, quando, variacao_id")
    .in(
      "variacao_id",
      variacoes.map((v) => v.id),
    )
    .order("quando", { ascending: false })
    .limit(20);

  const nomes = Object.fromEntries(variacoes.map((v) => [v.id, v.volume ? `${volumeParaCampo(v.volume)} ${v.unidade}` : "Única"]));
  return { produto: inicial, historico: (historico ?? []).map((h) => ({ ...h, variacao: nomes[h.variacao_id] ?? "" })) };
}
