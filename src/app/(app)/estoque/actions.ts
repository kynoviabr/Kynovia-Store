"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import type { EstadoFormulario } from "@/components/formulario";
import { mensagemDoErro } from "@/lib/erros";
import type { VariacaoEncontrada } from "@/lib/estoque";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Toda escrita do estoque passa por funções do banco, que conferem o papel de novo.
// Aqui só se valida o formato e se traduz o erro para o campo certo.

const SO_DONO_GERENTE = "Só dono e gerente fazem esta operação.";
const uuid = z.string().uuid();

async function exigirDonoOuGerente() {
  const sessao = await exigirLoja();
  return sessao.papel === "caixa" ? null : sessao;
}

function texto(dados: FormData, campo: string) {
  return String(dados.get(campo) ?? "").trim();
}

// ---------------------------------------------------------------------------
// Busca de produtos para os seletores (leitor ou nome)
// ---------------------------------------------------------------------------

export async function buscarVariacoes(termo: string): Promise<VariacaoEncontrada[]> {
  await exigirLoja();
  const limpo = termo.trim().slice(0, 100);
  if (!limpo) return [];
  const supabase = await criarClienteServidor();
  const { data } = await supabase.rpc("buscar_variacoes", { p_termo: limpo, p_limite: 10 });
  return (data ?? []).map((v) => ({ ...v, saldo: Number(v.saldo) }));
}

// Resolve os códigos de uma planilha de entrada de uma vez. Devolve por código digitado.
export async function resolverCodigos(codigos: string[]): Promise<Record<string, VariacaoEncontrada>> {
  if (!(await exigirDonoOuGerente())) return {};
  const unicos = [...new Set(codigos.map((c) => c.replace(/\s/g, "")).filter((c) => /^[\w.-]{1,30}$/.test(c)))].slice(0, 500);
  if (!unicos.length) return {};
  const lista = unicos.join(",");
  const listaMaiuscula = unicos.map((c) => c.toUpperCase()).join(",");
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("variacoes")
    .select("id, nome, ean, codigo, produtos!inner(nome, ativo, marcas(nome)), variacoes_custo(custo)")
    .eq("ativo", true)
    .eq("produtos.ativo", true)
    .or(`ean.in.(${lista}),codigo.in.(${lista}),codigo.in.(${listaMaiuscula})`);
  const mapa: Record<string, VariacaoEncontrada> = {};
  for (const v of data ?? []) {
    const encontrada: VariacaoEncontrada = {
      id: v.id,
      produto: v.produtos.nome,
      marca: v.produtos.marcas?.nome ?? null,
      variacao: v.nome,
      ean: v.ean,
      codigo: v.codigo,
      custo: v.variacoes_custo?.custo ?? null,
      saldo: 0,
      exato: true,
    };
    for (const c of unicos) {
      if (c === v.ean || c.toLowerCase() === v.codigo.toLowerCase()) mapa[c] = encontrada;
    }
  }
  return mapa;
}

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

const esquemaEntrada = z.object({
  id: uuid,
  local_id: uuid,
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data."),
  fornecedor: z.string().trim().max(120, "Até 120 caracteres."),
  documento: z.string().trim().max(60, "Até 60 caracteres."),
  observacao: z.string().trim().max(300, "Até 300 caracteres."),
  itens: z
    .array(
      z.object({
        variacao_id: uuid,
        quantidade: z.string().regex(/^\s*\d{1,6}\s*$/, "Quantidade inválida.").refine((q) => Number(q) > 0, "Quantidade inválida."),
        custo: z.string().trim(),
      }),
    )
    .min(1, "Adicione pelo menos um produto.")
    .max(500, "Uma entrada aceita até 500 produtos."),
});
export type DadosEntrada = z.input<typeof esquemaEntrada>;

export async function salvarEntrada(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirDonoOuGerente())) return { erro: SO_DONO_GERENTE };
  let bruto: unknown;
  try {
    bruto = JSON.parse(String(dados.get("dados") ?? ""));
  } catch {
    return { erro: "Não foi possível ler o formulário. Recarregue a página." };
  }
  const resultado = esquemaEntrada.safeParse(bruto);
  if (!resultado.success) {
    const campos: Record<string, string> = {};
    for (const i of resultado.error.issues) {
      const chave = i.path[0] === "itens" && i.path.length > 1 ? `i.${String(i.path[1])}.${String(i.path[2] ?? "")}` : String(i.path[0]);
      campos[chave] ??= i.message;
    }
    return { erro: campos.itens ?? "Confira os campos marcados.", campos };
  }
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("registrar_entrada", { p: resultado.data });
  if (error) {
    const indice = error.details;
    const campo = { custo_obrigatorio: "custo", quantidade_invalida: "quantidade", variacao_invalida: "variacao_id", item_repetido: "variacao_id" }[
      error.hint ?? ""
    ];
    if (campo && indice) return { erro: "Confira os produtos marcados.", campos: { [`i.${indice}.${campo}`]: error.message } };
    if (error.hint === "data_futura") return { erro: "Confira a data.", campos: { data: error.message } };
    if (error.hint === "entrada_duplicada") redirect(`/estoque/entradas/${resultado.data.id}`);
    return { erro: mensagemDoErro(error) };
  }
  redirect(`/estoque/entradas/${data}?salva=1`);
}

export async function cancelarEntrada(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirDonoOuGerente())) return { erro: SO_DONO_GERENTE };
  const motivo = texto(dados, "motivo");
  if (motivo.length < 3) return { campos: { motivo: "Informe o motivo do cancelamento." }, valores: { motivo } };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("cancelar_entrada", { p_id: texto(dados, "id"), p_motivo: motivo });
  if (error) return { erro: mensagemDoErro(error), valores: { motivo } };
  refresh();
  return { sucesso: "Entrada cancelada. O estoque foi devolvido." };
}

// ---------------------------------------------------------------------------
// Ajuste, transferência e mínimo
// ---------------------------------------------------------------------------

export async function ajustarEstoque(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirDonoOuGerente())) return { erro: SO_DONO_GERENTE };
  const valores = { quantidade: texto(dados, "quantidade"), motivo: texto(dados, "motivo"), local: texto(dados, "local") };
  const campos: Record<string, string> = {};
  if (!/^\d{1,6}$/.test(valores.quantidade)) campos.quantidade = "Informe a quantidade correta, zero ou mais.";
  if (valores.motivo.length < 3) campos.motivo = "Informe o motivo do ajuste.";
  if (Object.keys(campos).length) return { campos, valores };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("ajustar_estoque", {
    p_variacao: texto(dados, "variacao"),
    p_local: valores.local,
    p_quantidade: Number(valores.quantidade),
    p_motivo: valores.motivo,
  });
  if (error?.hint === "sem_diferenca") return { campos: { quantidade: error.message }, valores };
  if (error) return { erro: mensagemDoErro(error), valores };
  refresh();
  return { sucesso: "Estoque ajustado." };
}

export async function transferirEstoque(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirDonoOuGerente())) return { erro: SO_DONO_GERENTE };
  const valores = { quantidade: texto(dados, "quantidade"), origem: texto(dados, "origem"), destino: texto(dados, "destino") };
  if (!/^\d{1,6}$/.test(valores.quantidade) || Number(valores.quantidade) <= 0) {
    return { campos: { quantidade: "Informe uma quantidade maior que zero." }, valores };
  }
  if (valores.origem === valores.destino) return { campos: { destino: "Escolha um destino diferente da origem." }, valores };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("transferir_estoque", {
    p_variacao: texto(dados, "variacao"),
    p_origem: valores.origem,
    p_destino: valores.destino,
    p_quantidade: Number(valores.quantidade),
  });
  if (error?.hint === "saldo_insuficiente") return { campos: { quantidade: error.message }, valores };
  if (error) return { erro: mensagemDoErro(error), valores };
  refresh();
  return { sucesso: "Transferência feita." };
}

export async function definirMinimo(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirDonoOuGerente())) return { erro: SO_DONO_GERENTE };
  const minimo = texto(dados, "minimo");
  if (minimo && !/^\d{1,6}$/.test(minimo)) return { campos: { minimo: "Use um número inteiro, zero ou mais." }, valores: { minimo } };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("definir_minimo", {
    p_variacao: texto(dados, "variacao"),
    p_minimo: (minimo ? Number(minimo) : null) as number,
  });
  if (error) return { erro: mensagemDoErro(error), valores: { minimo } };
  refresh();
  return { sucesso: minimo ? "Estoque mínimo salvo." : "Estoque mínimo removido." };
}

// ---------------------------------------------------------------------------
// Contagem
// ---------------------------------------------------------------------------

export async function abrirContagem(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirDonoOuGerente())) return { erro: SO_DONO_GERENTE };
  const tipo = texto(dados, "tipo") === "inicial" ? "inicial" : "periodica";
  const marca = texto(dados, "marca");
  const tipoProduto = texto(dados, "tipo_produto");
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("abrir_contagem", {
    p_local: texto(dados, "local"),
    p_tipo: tipo,
    p_marca: uuid.safeParse(marca).success ? marca : undefined,
    p_tipo_produto: tipoProduto || undefined,
  });
  if (error) return { erro: mensagemDoErro(error) };
  redirect(`/estoque/contagens/${data}`);
}

export type Leitura = { variacao_id: string; produto: string; marca: string | null; variacao: string; contado: number };

export async function registrarLeitura(
  contagem: string,
  codigo: string | null,
  variacao: string | null,
  quantidade: number,
): Promise<{ leitura?: Leitura; erro?: string; naoEncontrado?: boolean }> {
  await exigirLoja();
  if (!Number.isInteger(quantidade) || Math.abs(quantidade) > 999999) return { erro: "Quantidade inválida." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("registrar_leitura", {
    p_contagem: contagem,
    p_codigo: codigo ?? undefined,
    p_variacao: variacao ?? undefined,
    p_quantidade: quantidade,
  });
  if (error) return { erro: mensagemDoErro(error), naoEncontrado: error.hint === "codigo_nao_encontrado" };
  return { leitura: data as unknown as Leitura };
}

export async function cancelarContagem(id: string): Promise<{ erro?: string }> {
  if (!(await exigirDonoOuGerente())) return { erro: SO_DONO_GERENTE };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("cancelar_contagem", { p_contagem: id });
  if (error) return { erro: mensagemDoErro(error) };
  redirect("/estoque/contagens");
}

export type ItemFechamento = {
  variacao_id: string;
  produto: string;
  variacao: string;
  sistema: number;
  contado: number;
  diferenca: number;
  lido: boolean;
  custo: number | null;
  valor: number | null;
};
export type ResultadoFechamento = {
  itens: ItemFechamento[];
  lidos: number;
  nao_lidos: number;
  iguais: number;
  valor_falta: number;
  valor_sobra: number;
  sem_custo: number;
  fechada: boolean;
};

export async function fecharContagem(id: string, confirmar: boolean): Promise<{ resultado?: ResultadoFechamento; erro?: string }> {
  if (!(await exigirDonoOuGerente())) return { erro: SO_DONO_GERENTE };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("fechar_contagem", { p_contagem: id, p_confirmar: confirmar });
  if (error) return { erro: mensagemDoErro(error) };
  if (confirmar) refresh();
  return { resultado: data as unknown as ResultadoFechamento };
}

export type LinhaContagem = { linha: number; codigo: string; quantidade: string; custo: string };
export type ResultadoContagemInicial = { validas: number; unidades: number; erros: { linha: number; mensagem: string }[]; contagem_id: string | null };

export async function importarContagemInicial(
  local: string,
  linhas: LinhaContagem[],
  confirmar: boolean,
  arquivo: string,
): Promise<{ resultado?: ResultadoContagemInicial; erro?: string }> {
  if (!(await exigirDonoOuGerente())) return { erro: SO_DONO_GERENTE };
  if (!uuid.safeParse(local).success) return { erro: "Escolha o local." };
  if (!Array.isArray(linhas) || !linhas.length) return { erro: "O arquivo não tem linhas." };
  if (linhas.length > 2000) return { erro: "O arquivo tem mais de 2.000 linhas. Divida em partes." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("importar_contagem_inicial", {
    p_local: local,
    p_linhas: linhas,
    p_confirmar: confirmar,
    p_arquivo: arquivo.slice(0, 200),
  });
  if (error) return { erro: mensagemDoErro(error) };
  if (confirmar) refresh();
  return { resultado: data as unknown as ResultadoContagemInicial };
}

// ---------------------------------------------------------------------------
// Perdas
// ---------------------------------------------------------------------------

export async function registrarPerda(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  let p: Record<string, string>;
  try {
    p = JSON.parse(String(dados.get("dados") ?? ""));
  } catch {
    return { erro: "Não foi possível ler o formulário. Recarregue a página." };
  }
  const campos: Record<string, string> = {};
  if (!uuid.safeParse(p.variacao_id).success) campos.variacao = "Escolha o produto.";
  if (!/^\d{1,6}$/.test(p.quantidade ?? "") || Number(p.quantidade) <= 0) campos.quantidade = "Informe uma quantidade maior que zero.";
  if (!p.motivo) campos.motivo = "Escolha o motivo.";
  if (p.motivo === "outro" && !p.observacao?.trim()) campos.observacao = "Descreva o que aconteceu.";
  if ((p.observacao ?? "").length > 300) campos.observacao = "Até 300 caracteres.";
  if (Object.keys(campos).length) return { erro: "Confira os campos marcados.", campos };
  if (p.foto_path && !p.foto_path.startsWith(`${sessao.tenantId}/perda/${p.id}/`)) return { erro: "Foto inválida. Envie de novo." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("registrar_perda", { p });
  if (error?.hint === "perda_duplicada") redirect("/estoque/perdas");
  if (error) {
    const campo = { quantidade_invalida: "quantidade", motivo_invalido: "motivo", observacao_obrigatoria: "observacao", variacao_invalida: "variacao" }[
      error.hint ?? ""
    ];
    if (campo) return { erro: "Confira os campos marcados.", campos: { [campo]: error.message } };
    return { erro: mensagemDoErro(error) };
  }
  // Atualiza também a barra lateral e as abas, que mostram as pendentes.
  refresh();
  redirect("/estoque/perdas?registrada=1");
}

export async function decidirPerda(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirDonoOuGerente())) return { erro: SO_DONO_GERENTE };
  const aprovar = texto(dados, "decisao") === "aprovar";
  const motivo = texto(dados, "motivo");
  if (!aprovar && motivo.length < 3) return { campos: { motivo: "Informe o motivo da recusa." }, valores: { motivo } };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("decidir_perda", {
    p_id: texto(dados, "id"),
    p_aprovar: aprovar,
    p_motivo_recusa: motivo || undefined,
  });
  if (error) return { erro: mensagemDoErro(error), valores: { motivo } };
  refresh();
  return { sucesso: aprovar ? "Perda aprovada. O estoque foi baixado." : "Perda recusada." };
}

// ---------------------------------------------------------------------------
// Locais (só o dono)
// ---------------------------------------------------------------------------

export async function salvarLocal(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono altera os locais de estoque." };
  const valores = { nome: texto(dados, "nome") };
  if (valores.nome.length < 2 || valores.nome.length > 40) return { campos: { nome: "Use de 2 a 40 caracteres." }, valores };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("salvar_local", {
    p: {
      id: texto(dados, "id") || null,
      nome: valores.nome,
      vende: dados.get("vende") === "on",
      // Na edição o formulário manda "editando"; aí checkbox desmarcado quer dizer inativo.
      ativo: dados.get("editando") ? dados.get("ativo") === "on" : true,
    },
  });
  if (error?.hint === "nome_duplicado") return { campos: { nome: error.message }, valores };
  if (error) return { erro: mensagemDoErro(error), valores };
  refresh();
  return { sucesso: "Local salvo." };
}
