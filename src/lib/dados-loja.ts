import "server-only";
import { z } from "zod";
import type { EstadoFormulario } from "@/components/formulario";
import { cnpjValido, cpfValido, UFS } from "@/lib/documentos";
import { somenteDigitos } from "@/lib/formatos";
import type { TablesUpdate } from "@/lib/supabase/database.types";
import { criarClienteServidor } from "@/lib/supabase/server";

// Validação e gravação dos dados da loja, usadas pelo assistente inicial e por Configurações › Loja.
// A regra "dono edita" do banco é quem garante que só o dono grava.

export function errosDe(issues: z.core.$ZodIssue[]) {
  const campos: Record<string, string> = {};
  for (const i of issues) campos[String(i.path[0])] ??= i.message;
  return campos;
}

export function valoresDe(dados: FormData) {
  const valores: Record<string, string> = {};
  dados.forEach((v, k) => {
    if (typeof v === "string" && !k.startsWith("$")) valores[k] = v;
  });
  return valores;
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

const esquemaEmail = z.object({
  remetente_nome: z.string().trim().min(2, "Informe o nome que aparece no e-mail.").max(60),
  email_resposta: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
});

// Grava a mudança e confere que uma linha mudou (a RLS recusa em silêncio quem não é dono).
async function gravar(mudanca: TablesUpdate<"lojas">, valores: Record<string, string>): Promise<EstadoFormulario | null> {
  const supabase = await criarClienteServidor();
  const { data: loja } = await supabase.from("lojas").select("id").maybeSingle();
  if (!loja) return { erro: "Loja não encontrada.", valores };
  const { data, error } = await supabase.from("lojas").update(mudanca).eq("id", loja.id).select("id");
  if (error) return { erro: "Não foi possível salvar. Tente de novo.", valores };
  if (!data?.length) return { erro: "Só o dono altera os dados da loja.", valores };
  return null;
}

// Devolve o estado de erro, ou null quando gravou.
export async function gravarDadosLoja(dados: FormData): Promise<EstadoFormulario | null> {
  const valores = valoresDe(dados);
  const resultado = esquemaDados.safeParse({
    ...valores,
    documento: somenteDigitos(dados.get("documento")),
    telefone: somenteDigitos(dados.get("telefone")),
    cep: somenteDigitos(dados.get("cep")),
  });
  if (!resultado.success) return { campos: errosDe(resultado.error.issues), valores };
  const { complemento, logo_path, ...resto } = resultado.data;
  return gravar({ ...resto, complemento: complemento || null, ...(logo_path ? { logo_path } : {}) }, valores);
}

export async function gravarEmailLoja(dados: FormData): Promise<EstadoFormulario | null> {
  const valores = valoresDe(dados);
  const resultado = esquemaEmail.safeParse(valores);
  if (!resultado.success) return { campos: errosDe(resultado.error.issues), valores };
  return gravar(resultado.data, valores);
}
