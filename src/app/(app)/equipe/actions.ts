"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { EstadoFormulario } from "@/components/formulario";
import { enviarEmailConvite } from "@/lib/email/convite";
import { criarClienteServidor } from "@/lib/supabase/server";

export type EstadoConvite = EstadoFormulario & { link?: string };

type RespostaConvite = { token: string; email: string; papel: string };

// Mensagens do banco (raise exception) já vêm em português para o usuário.
function mensagemDoErro(error: { message: string } | null) {
  return error?.message && !error.message.includes("violates") ? error.message : "Não foi possível concluir. Tente de novo.";
}

async function enviar(resposta: RespostaConvite): Promise<EstadoConvite> {
  const supabase = await criarClienteServidor();
  const { data: loja } = await supabase.from("lojas").select("nome, email_resposta").maybeSingle();
  const envio = await enviarEmailConvite(
    {
      para: resposta.email,
      token: resposta.token,
      papel: resposta.papel,
      nomeLoja: loja?.nome ?? "sua loja",
      emailResposta: loja?.email_resposta,
    },
    supabase,
  );
  refresh();
  if (envio.enviado) return { sucesso: `Convite enviado para ${resposta.email}. Vale por 7 dias.` };
  // Sem Resend configurada: o dono copia o link e manda pela conversa.
  return {
    sucesso: `Convite criado para ${resposta.email}. O envio por e-mail ainda não está ativo: copie o link e envie para a pessoa.`,
    link: envio.link,
  };
}

const esquemaConvite = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  papel: z.enum(["dono", "gerente", "caixa"], { message: "Escolha o papel." }),
});

export async function convidar(_: EstadoConvite, dados: FormData): Promise<EstadoConvite> {
  const valores = { email: String(dados.get("email") ?? ""), papel: String(dados.get("papel") ?? "") };
  const resultado = esquemaConvite.safeParse({ email: dados.get("email"), papel: dados.get("papel") });
  if (!resultado.success) {
    const campos: Record<string, string> = {};
    resultado.error.issues.forEach((i) => (campos[String(i.path[0])] ??= i.message));
    return { campos, valores };
  }
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("convidar", { p_email: resultado.data.email, p_papel: resultado.data.papel });
  if (error) return { erro: mensagemDoErro(error), valores };
  return enviar(data as RespostaConvite);
}

export async function reenviarConvite(_: EstadoConvite, dados: FormData): Promise<EstadoConvite> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("reenviar_convite", { p_convite_id: String(dados.get("convite_id")) });
  if (error) return { erro: mensagemDoErro(error) };
  return enviar(data as RespostaConvite);
}

export async function cancelarConvite(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("cancelar_convite", { p_convite_id: String(dados.get("convite_id")) });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return { sucesso: "Convite cancelado." };
}

export async function trocarPapel(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("trocar_papel", {
    p_vinculo_id: String(dados.get("vinculo_id")),
    p_papel: String(dados.get("papel")),
  });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return { sucesso: "Papel atualizado. Vale no próximo acesso da pessoa." };
}

export async function removerUsuario(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("remover_usuario", { p_vinculo_id: String(dados.get("vinculo_id")) });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return { sucesso: "Pessoa removida. O acesso dela foi encerrado." };
}
