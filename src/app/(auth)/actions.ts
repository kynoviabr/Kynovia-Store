"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { EstadoFormulario } from "@/components/formulario";
import { siteUrl } from "@/lib/supabase/env";
import { criarClienteServidor } from "@/lib/supabase/server";

// Só aceita caminhos internos para o redirecionamento depois do login.
function destinoSeguro(valor: FormDataEntryValue | null) {
  const texto = String(valor ?? "");
  return texto.startsWith("/") && !texto.startsWith("//") ? texto : "/";
}

const email = z.string().trim().toLowerCase().email("Informe um e-mail válido.");
const senha = z
  .string()
  .min(8, "A senha precisa ter pelo menos 8 caracteres.")
  .regex(/[a-zA-Z]/, "Use pelo menos uma letra.")
  .regex(/[0-9]/, "Use pelo menos um número.");

function errosDe(resultado: z.ZodSafeParseError<unknown>) {
  const campos: Record<string, string> = {};
  for (const problema of resultado.error.issues) {
    const chave = String(problema.path[0] ?? "");
    if (!campos[chave]) campos[chave] = problema.message;
  }
  return campos;
}

export async function entrar(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const valores = { email: String(dados.get("email") ?? "") };
  const resultado = z.object({ email, senha: z.string().min(1, "Informe a senha.") }).safeParse({
    email: dados.get("email"),
    senha: dados.get("senha"),
  });
  if (!resultado.success) return { campos: errosDe(resultado), valores };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({
    email: resultado.data.email,
    password: resultado.data.senha,
  });
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { erro: "Confirme seu e-mail pelo link que enviamos antes de entrar.", valores };
    }
    return { erro: "E-mail ou senha incorretos.", valores };
  }
  redirect(destinoSeguro(dados.get("proximo")));
}

export async function entrarComGoogle(dados: FormData) {
  const supabase = await criarClienteServidor();
  const proximo = destinoSeguro(dados.get("proximo"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${siteUrl}/auth/callback?proximo=${encodeURIComponent(proximo)}` },
  });
  if (error || !data.url) redirect("/entrar?erro=google");
  redirect(data.url);
}

export async function criarConta(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const valores = { nome: String(dados.get("nome") ?? ""), email: String(dados.get("email") ?? "") };
  const resultado = z
    .object({
      nome: z.string().trim().min(2, "Informe seu nome."),
      email,
      senha,
      confirmacao: z.string(),
    })
    .refine((v) => v.senha === v.confirmacao, { path: ["confirmacao"], message: "As senhas não são iguais." })
    .safeParse({
      nome: dados.get("nome"),
      email: dados.get("email"),
      senha: dados.get("senha"),
      confirmacao: dados.get("confirmacao"),
    });
  if (!resultado.success) return { campos: errosDe(resultado), valores };

  const proximo = destinoSeguro(dados.get("proximo"));
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.auth.signUp({
    email: resultado.data.email,
    password: resultado.data.senha,
    options: {
      data: { full_name: resultado.data.nome },
      emailRedirectTo: `${siteUrl}/auth/callback?proximo=${encodeURIComponent(proximo)}`,
    },
  });
  if (error) {
    if (error.code === "user_already_exists") {
      return { erro: "Já existe uma conta com este e-mail. Entre ou recupere a senha.", valores };
    }
    if (error.code === "weak_password") {
      return { campos: { senha: "Senha fraca. Use letras e números, com pelo menos 8 caracteres." }, valores };
    }
    return { erro: "Não foi possível criar a conta. Tente de novo.", valores };
  }
  if (data.session) redirect(proximo);
  return { sucesso: `Enviamos um link de confirmação para ${resultado.data.email}. Abra o e-mail para continuar.` };
}

export async function recuperarSenha(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const valores = { email: String(dados.get("email") ?? "") };
  const resultado = z.object({ email }).safeParse({ email: dados.get("email") });
  if (!resultado.success) return { campos: errosDe(resultado), valores };

  const supabase = await criarClienteServidor();
  await supabase.auth.resetPasswordForEmail(resultado.data.email, {
    redirectTo: `${siteUrl}/auth/callback?proximo=/redefinir-senha`,
  });
  // Mesma resposta com ou sem conta, para não revelar quem está cadastrado.
  return { sucesso: "Se houver uma conta com este e-mail, você vai receber um link para criar uma nova senha." };
}

export async function redefinirSenha(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const resultado = z
    .object({ senha, confirmacao: z.string() })
    .refine((v) => v.senha === v.confirmacao, { path: ["confirmacao"], message: "As senhas não são iguais." })
    .safeParse({ senha: dados.get("senha"), confirmacao: dados.get("confirmacao") });
  if (!resultado.success) return { campos: errosDe(resultado) };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.updateUser({ password: resultado.data.senha });
  if (error) {
    if (error.code === "same_password") return { campos: { senha: "Use uma senha diferente da atual." } };
    return { erro: "O link expirou. Peça um novo link de recuperação." };
  }
  redirect("/");
}

// Renova o token para o hook recalcular tenant_id e papel.
export async function atualizarSessao() {
  const supabase = await criarClienteServidor();
  await supabase.auth.refreshSession();
  redirect("/");
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect("/entrar");
}
