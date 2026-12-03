"use server";

import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";

export type ResultadoConvite = {
  motivo?:
    | "invalido"
    | "cancelado"
    | "ja_aceito"
    | "expirado"
    | "email_diferente"
    | "ja_vinculado"
    | "loja_nao_criada"
    | "sem_sessao"
    | "erro";
  emailConvite?: string;
  pedidoEnviado?: boolean;
};

type RespostaAceite = { ok: boolean; motivo?: ResultadoConvite["motivo"]; email_convite?: string };

// Depois de aceitar, renova o token para o hook colocar tenant_id e papel.
async function concluir(resposta: RespostaAceite | null): Promise<ResultadoConvite> {
  if (!resposta) return { motivo: "erro" };
  if (!resposta.ok) return { motivo: resposta.motivo ?? "erro", emailConvite: resposta.email_convite };
  const supabase = await criarClienteServidor();
  await supabase.auth.refreshSession();
  redirect("/");
}

export async function aceitarPorToken(_: ResultadoConvite, dados: FormData): Promise<ResultadoConvite> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("aceitar_convite", { p_token: String(dados.get("token") ?? "") });
  if (error) return { motivo: "erro" };
  return concluir(data as RespostaAceite);
}

export async function aceitarPorId(_: ResultadoConvite, dados: FormData): Promise<ResultadoConvite> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("aceitar_convite_por_id", {
    p_convite_id: String(dados.get("convite_id") ?? ""),
  });
  if (error) return { motivo: "erro" };
  return concluir(data as RespostaAceite);
}

export async function pedirNovoConvite(_: ResultadoConvite, dados: FormData): Promise<ResultadoConvite> {
  const supabase = await criarClienteServidor();
  const token = dados.get("token");
  const conviteId = dados.get("convite_id");
  const { data, error } = await supabase.rpc("pedir_novo_convite", {
    p_token: token ? String(token) : undefined,
    p_convite_id: conviteId ? String(conviteId) : undefined,
  });
  if (error || !(data as { ok: boolean })?.ok) return { motivo: "expirado", pedidoEnviado: false };
  return { motivo: "expirado", pedidoEnviado: true };
}
