"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import type { EstadoFormulario } from "@/components/formulario";
import { CONCENTRACOES, eanValido, GENEROS, lerNumero, LIMITE_LINHAS, TIPOS, UNIDADES, type LinhaPlanilha } from "@/lib/catalogo";
import { mensagemDoErro } from "@/lib/erros";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

const texto = (max: number, msg: string) => z.string().trim().max(max, msg);

const esquemaVariacao = z
  .object({
    id: z.string().uuid().optional(),
    volume: z.string().trim(),
    unidade: z.enum(Object.keys(UNIDADES) as [string, ...string[]], { message: "Escolha a unidade." }),
    ean: z.string().transform((v) => v.replace(/\s/g, "")),
    codigo: texto(30, "Até 30 caracteres."),
    preco_venda: z.string().trim(),
    custo: z.string().trim(),
    ativo: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.volume && !(Number(lerNumero(v.volume)) > 0))
      ctx.addIssue({ code: "custom", path: ["volume"], message: "Volume inválido." });
    if (v.ean && !eanValido(v.ean))
      ctx.addIssue({ code: "custom", path: ["ean"], message: "EAN inválido. Confira os números." });
    const preco = lerNumero(v.preco_venda);
    if (v.preco_venda && !(Number(preco) > 0))
      ctx.addIssue({ code: "custom", path: ["preco_venda"], message: "Preço inválido." });
    else if (v.ativo && preco === null)
      ctx.addIssue({ code: "custom", path: ["preco_venda"], message: "Informe o preço." });
    if (v.custo && !(Number(lerNumero(v.custo)) > 0))
      ctx.addIssue({ code: "custom", path: ["custo"], message: "Custo inválido." });
  });

const esquemaProduto = z
  .object({
    id: z.string().uuid(),
    novo: z.boolean(),
    marca: texto(80, "Até 80 caracteres."),
    nome: z.string().trim().min(2, "Informe o nome do produto.").max(150, "Até 150 caracteres."),
    tipo: z.enum(Object.keys(TIPOS) as [string, ...string[]], { message: "Escolha o tipo." }),
    concentracao: z.enum(["", ...Object.keys(CONCENTRACOES)] as [string, ...string[]]),
    genero: z.enum(["", ...Object.keys(GENEROS)] as [string, ...string[]]),
    descricao: texto(500, "Até 500 caracteres."),
    foto_path: z.string(),
    ativo: z.boolean(),
    variacoes: z.array(esquemaVariacao).min(1, "Adicione pelo menos uma variação."),
  })
  .superRefine((p, ctx) => {
    if (p.concentracao && p.tipo !== "perfume")
      ctx.addIssue({ code: "custom", path: ["concentracao"], message: "Concentração só vale para perfume." });
    const eans = p.variacoes.map((v) => v.ean).filter(Boolean);
    p.variacoes.forEach((v, i) => {
      if (v.ean && eans.indexOf(v.ean) !== eans.lastIndexOf(v.ean))
        ctx.addIssue({ code: "custom", path: ["variacoes", i, "ean"], message: "EAN repetido neste produto." });
    });
  });

export type DadosProduto = z.input<typeof esquemaProduto>;

// Campos com erro: "nome", "v.0.ean", "v.1.preco_venda"...
function campoDe(path: PropertyKey[]) {
  return path[0] === "variacoes" ? `v.${String(path[1])}.${String(path[2] ?? "")}` : String(path[0]);
}

export async function salvarProduto(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return { erro: "Só dono e gerente alteram o catálogo." };

  let bruto: unknown;
  try {
    bruto = JSON.parse(String(dados.get("dados") ?? ""));
  } catch {
    return { erro: "Não foi possível ler o formulário. Recarregue a página." };
  }
  const resultado = esquemaProduto.safeParse(bruto);
  if (!resultado.success) {
    const campos: Record<string, string> = {};
    resultado.error.issues.forEach((i) => (campos[campoDe(i.path)] ??= i.message));
    return { erro: "Confira os campos marcados.", campos };
  }
  const p = resultado.data;
  // A foto só vale se estiver na pasta deste produto, dentro do tenant da sessão.
  if (p.foto_path && !p.foto_path.startsWith(`${sessao.tenantId}/produto/${p.id}/`)) {
    return { erro: "Foto inválida. Envie de novo." };
  }

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("salvar_produto", {
    p: {
      ...p,
      variacoes: p.variacoes.map((v) => ({
        ...v,
        volume: lerNumero(v.volume),
        preco_venda: lerNumero(v.preco_venda),
        custo: lerNumero(v.custo),
      })),
    },
  });
  if (error) {
    const indice = error.details?.split("|")[0];
    const porHint: Record<string, string> = {
      ean_invalido: `v.${indice}.ean`,
      ean_duplicado: `v.${indice}.ean`,
      codigo_duplicado: `v.${indice}.codigo`,
      preco_obrigatorio: `v.${indice}.preco_venda`,
      produto_duplicado: "nome",
    };
    const campo = error.hint ? porHint[error.hint] : undefined;
    if (campo) return { erro: "Confira os campos marcados.", campos: { [campo]: error.message } };
    return { erro: mensagemDoErro(error) };
  }
  redirect(`/produtos/${data}?salvo=1`);
}

const esquemaMarca = z.object({
  id: z.string().uuid(),
  nome: z.string().trim().min(1, "Informe o nome.").max(80, "Até 80 caracteres."),
});

export async function renomearMarca(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const valores = { nome: String(dados.get("nome") ?? "") };
  const resultado = esquemaMarca.safeParse({ id: dados.get("id"), nome: dados.get("nome") });
  if (!resultado.success) return { campos: { nome: resultado.error.issues[0].message }, valores };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("marcas")
    .update({ nome: resultado.data.nome })
    .eq("id", resultado.data.id)
    .select("id");
  if (error?.code === "23505") return { campos: { nome: "Já existe uma marca com este nome." }, valores };
  if (error || !data?.length) return { erro: mensagemDoErro(error), valores };
  refresh();
  return { sucesso: "Marca renomeada." };
}

export type ResultadoImportacao = {
  produtos_novos: number;
  variacoes_novas: number;
  variacoes_atualizadas: number;
  erros: { linha: number; mensagem: string }[];
};

// Prévia (confirmar = false) e gravação (true) usam a mesma validação do banco.
export async function importarPlanilha(
  linhas: LinhaPlanilha[],
  confirmar: boolean,
  arquivo: string,
): Promise<{ resultado?: ResultadoImportacao; erro?: string }> {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return { erro: "Só dono e gerente importam planilhas." };
  if (!Array.isArray(linhas) || linhas.length === 0) return { erro: "O arquivo não tem linhas de produto." };
  if (linhas.length > LIMITE_LINHAS) return { erro: "O arquivo tem mais de 2.000 linhas. Divida em partes." };

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("importar_catalogo", {
    p_linhas: linhas,
    p_confirmar: confirmar,
    p_arquivo: arquivo.slice(0, 200),
  });
  if (error) return { erro: mensagemDoErro(error) };
  if (confirmar) refresh();
  return { resultado: data as unknown as ResultadoImportacao };
}

// ---------------------------------------------------------------------------
// Kits (M4): produto com preço próprio formado por outras variações.
// ---------------------------------------------------------------------------

const esquemaKit = z.object({
  id: z.string().uuid(),
  novo: z.boolean(),
  nome: z.string().trim().min(2, "Informe o nome do kit.").max(150, "Até 150 caracteres."),
  preco_venda: z.string().trim().refine((v) => Number(lerNumero(v)) > 0, "Informe o preço."),
  ean: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .refine((v) => !v || eanValido(v), "EAN inválido. Confira os números."),
  codigo: texto(30, "Até 30 caracteres."),
  ativo: z.boolean(),
  componentes: z
    .array(z.object({ variacao_id: z.string().uuid(), quantidade: z.number().int().min(1, "Mínimo 1.").max(99, "Máximo 99.") }))
    .min(1, "Adicione os produtos que formam o kit."),
});
export type DadosKit = z.input<typeof esquemaKit>;

export async function salvarKit(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return { erro: "Só dono e gerente cadastram kits." };
  let bruto: unknown;
  try {
    bruto = JSON.parse(String(dados.get("dados") ?? ""));
  } catch {
    return { erro: "Não foi possível ler o formulário. Recarregue a página." };
  }
  const resultado = esquemaKit.safeParse(bruto);
  if (!resultado.success) {
    const campos: Record<string, string> = {};
    resultado.error.issues.forEach((i) => (campos[i.path[0] === "componentes" && i.path.length > 1 ? `c.${String(i.path[1])}` : String(i.path[0])] ??= i.message));
    return { erro: campos.componentes ?? "Confira os campos marcados.", campos };
  }
  const k = resultado.data;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("salvar_kit", { p: { ...k, preco_venda: lerNumero(k.preco_venda) } });
  if (error) {
    const campo = { ean_duplicado: "ean", ean_invalido: "ean", codigo_duplicado: "codigo", produto_duplicado: "nome" }[error.hint ?? ""];
    if (campo) return { erro: "Confira os campos marcados.", campos: { [campo]: error.message } };
    if (error.hint === "componente_invalido" || error.hint === "quantidade_invalida") {
      return { erro: "Confira os produtos do kit.", campos: { [`c.${error.details}`]: error.message } };
    }
    return { erro: mensagemDoErro(error) };
  }
  redirect(`/produtos/kits/${data}?salvo=1`);
}
