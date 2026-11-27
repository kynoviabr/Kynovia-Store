"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { enviarEmailConvite } from "@/lib/email/convite";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { EstadoConvite } from "@/app/(app)/equipe/actions";

type RespostaConvite = { token: string; email: string };

async function enviar(resposta: RespostaConvite, nomeLoja: string): Promise<EstadoConvite> {
  const envio = await enviarEmailConvite({ para: resposta.email, token: resposta.token, papel: "dono", nomeLoja });
  refresh();
  if (envio.enviado) return { sucesso: `Convite enviado para ${resposta.email}. Vale por 7 dias.` };
  return {
    sucesso: `Convite criado para ${resposta.email}. O envio por e-mail ainda não está ativo: copie o link e envie para o dono.`,
    link: envio.link,
  };
}

const esquema = z.object({
  nome: z.string().trim().min(2, "Informe o nome da loja.").max(120, "Use até 120 caracteres."),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
});

export async function criarLoja(_: EstadoConvite, dados: FormData): Promise<EstadoConvite> {
  const valores = { nome: String(dados.get("nome") ?? ""), email: String(dados.get("email") ?? "") };
  const resultado = esquema.safeParse(valores);
  if (!resultado.success) {
    const campos: Record<string, string> = {};
    resultado.error.issues.forEach((i) => (campos[String(i.path[0])] ??= i.message));
    return { campos, valores };
  }
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_criar_tenant", {
    p_nome: resultado.data.nome,
    p_email_dono: resultado.data.email,
  });
  if (error) return { erro: error.message || "Não foi possível criar a loja.", valores };
  return enviar(data as RespostaConvite, resultado.data.nome);
}

export async function reenviarConviteDono(_: EstadoConvite, dados: FormData): Promise<EstadoConvite> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_reenviar_convite_dono", { p_tenant: String(dados.get("tenant_id")) });
  if (error) return { erro: error.message || "Não foi possível reenviar." };
  return enviar(data as RespostaConvite, String(dados.get("nome") ?? "sua loja"));
}
