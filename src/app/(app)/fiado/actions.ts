"use server";

import { refresh } from "next/cache";
import type { EstadoFormulario } from "@/components/formulario";
import { mensagemDoErro } from "@/lib/erros";
import { lerValor } from "@/lib/pdv";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Controle de fiado (M4). Toda escrita passa por funções do banco, que conferem papel, caixa e valores.

function texto(dados: FormData, campo: string) {
  return String(dados.get(campo) ?? "").trim();
}

// "Receber tudo": o valor abate do fiado que vence primeiro para o último.
export async function receberTudo(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  await exigirLoja();
  const valores = { valor: texto(dados, "valor"), forma: texto(dados, "forma") };
  const valor = lerValor(valores.valor);
  if (valor === null || valor <= 0) return { campos: { valor: "Informe o valor recebido." }, valores };
  if (!valores.forma) return { campos: { forma: "Escolha como o cliente pagou." }, valores };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("receber_fiados_cliente", {
    p_cliente: texto(dados, "cliente"),
    p_forma: valores.forma,
    p_valor: valor,
  });
  if (error?.hint === "valor_invalido") return { campos: { valor: error.message }, valores };
  if (error) return { erro: mensagemDoErro(error), valores };
  refresh();
  const r = data as { quitados: number; restante: number };
  return { sucesso: r.restante > 0 ? "Recebimento registrado." : "Tudo recebido." };
}

export async function mudarVencimento(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  const valores = { vencimento: texto(dados, "vencimento"), motivo: texto(dados, "motivo") };
  if (sessao.papel === "caixa") return { erro: "Só dono e gerente mudam o vencimento.", valores };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valores.vencimento)) return { campos: { vencimento: "Escolha a nova data." }, valores };
  if (valores.motivo.length < 3) return { campos: { motivo: "Conte o motivo da mudança." }, valores };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("mudar_vencimento_fiado", {
    p_fiado: texto(dados, "fiado"),
    p_vencimento: valores.vencimento,
    p_motivo: valores.motivo.slice(0, 300),
  });
  if (error?.hint === "vencimento_invalido") return { campos: { vencimento: error.message }, valores };
  if (error?.hint === "motivo_invalido") return { campos: { motivo: error.message }, valores };
  if (error) return { erro: mensagemDoErro(error), valores };
  refresh();
  return { sucesso: "Vencimento alterado." };
}

export async function perdoarFiado(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  const valores = { motivo: texto(dados, "motivo") };
  if (sessao.papel !== "dono") return { erro: "Só o dono dá baixa em fiado.", valores };
  if (valores.motivo.length < 3) return { campos: { motivo: "Conte o motivo da baixa." }, valores };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("perdoar_fiado", { p_fiado: texto(dados, "fiado"), p_motivo: valores.motivo.slice(0, 300) });
  if (error?.hint === "motivo_invalido") return { campos: { motivo: error.message }, valores };
  if (error) return { erro: mensagemDoErro(error), valores };
  refresh();
  return { sucesso: "Baixa registrada." };
}

// O botão "Cobrar" abre o WhatsApp no navegador; aqui só fica gravado quem cobrou e quando.
export async function registrarCobranca(cliente: string): Promise<{ erro?: string }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("registrar_cobranca_fiado", { p_cliente: cliente });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return {};
}
