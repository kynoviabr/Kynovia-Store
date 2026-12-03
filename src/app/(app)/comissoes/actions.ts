"use server";

import { refresh } from "next/cache";
import type { EstadoFormulario } from "@/components/formulario";
import { mensagemDoErro } from "@/lib/erros";
import { lerValor } from "@/lib/pdv";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Comissões (M6). O banco confere o papel em cada função.

function texto(dados: FormData, campo: string) {
  return String(dados.get(campo) ?? "").trim();
}
const mesValido = (m: string) => (/^\d{4}-\d{2}$/.test(m) ? `${m}-01` : null);

export async function salvarVendedor(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono cadastra vendedores." };
  const valores = { nome: texto(dados, "nome"), percentual: texto(dados, "percentual") };
  if (valores.nome.length < 2) return { campos: { nome: "Informe o nome." }, valores };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("salvar_vendedor", {
    p: {
      id: texto(dados, "id") || null,
      nome: valores.nome,
      percentual: valores.percentual,
      ativo: dados.get("editando") ? dados.get("ativo") === "on" : true,
    },
  });
  if (error?.hint === "percentual_invalido") return { campos: { percentual: error.message }, valores };
  if (error) return { erro: mensagemDoErro(error), valores };
  refresh();
  return { sucesso: "Vendedor salvo." };
}

export async function definirPadrao(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono define o percentual padrão." };
  const valor = lerValor(texto(dados, "padrao"));
  if (valor === null || valor < 0 || valor > 100) return { campos: { padrao: "Use um número de 0 a 100." }, valores: { padrao: texto(dados, "padrao") } };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("definir_comissao_padrao", { p_percentual: valor });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return { sucesso: "Percentual padrão salvo." };
}

export async function fecharMes(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono fecha as comissões." };
  const mes = mesValido(texto(dados, "mes"));
  if (!mes) return { erro: "Mês inválido." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("fechar_comissoes", { p_mes: mes });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return { sucesso: "Mês fechado." };
}

export async function pagarComissao(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono registra o pagamento." };
  const mes = mesValido(texto(dados, "mes"));
  const data = texto(dados, "data");
  const forma = texto(dados, "forma");
  if (!mes) return { erro: "Mês inválido." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { campos: { data: "Informe a data do pagamento." } };
  if (!forma) return { campos: { forma: "Escolha como foi pago." } };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("pagar_comissao", { p_mes: mes, p_vendedor: texto(dados, "vendedor"), p_forma: forma, p_data: data });
  if (error?.hint === "data_invalida") return { campos: { data: error.message } };
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return { sucesso: "Pagamento registrado." };
}

export async function trocarVendedor(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return { erro: "Só dono e gerente trocam o vendedor." };
  const motivo = texto(dados, "motivo");
  const vendedor = texto(dados, "vendedor");
  if (!vendedor) return { campos: { vendedor: "Escolha o vendedor." }, valores: { motivo } };
  if (motivo.length < 3) return { campos: { motivo: "Informe o motivo da troca." }, valores: { motivo } };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("trocar_vendedor", { p_venda: texto(dados, "venda"), p_vendedor: vendedor, p_motivo: motivo });
  if (error?.hint === "mesmo_vendedor") return { campos: { vendedor: error.message }, valores: { motivo } };
  if (error) return { erro: mensagemDoErro(error), valores: { motivo } };
  refresh();
  return { sucesso: "Vendedor trocado." };
}
