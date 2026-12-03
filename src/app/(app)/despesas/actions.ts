"use server";

import { refresh } from "next/cache";
import type { EstadoFormulario } from "@/components/formulario";
import { mensagemDoErro } from "@/lib/erros";
import { lerValor } from "@/lib/pdv";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Despesas (M7). O banco confere o papel em cada função.

function texto(dados: FormData, campo: string) {
  return String(dados.get(campo) ?? "").trim();
}

const CAMPO_POR_HINT: Record<string, string> = {
  categoria_invalida: "categoria",
  descricao_invalida: "descricao",
  valor_invalido: "valor",
  data_invalida: "data_pagamento",
  vencimento_invalido: "vencimento",
  forma_invalida: "forma",
  sangria_maior: "saiu_do_caixa",
  dia_invalido: "dia_vencimento",
  nome_invalido: "nome",
  nome_duplicado: "nome",
  motivo_obrigatorio: "motivo",
};

function erroDoBanco(error: { message: string; hint?: string | null }, valores: Record<string, string>): EstadoFormulario {
  const campo = error.hint ? CAMPO_POR_HINT[error.hint] : undefined;
  if (campo) return { campos: { [campo]: error.message }, valores };
  return { erro: mensagemDoErro(error), valores };
}

async function exigirGestao() {
  const sessao = await exigirLoja();
  return sessao.papel === "caixa" ? null : sessao;
}

export async function salvarDespesa(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirGestao())) return { erro: "Só dono e gerente lançam despesas." };
  const valores = Object.fromEntries([...dados.entries()].map(([k, v]) => [k, String(v)]));
  const paga = dados.get("paga") === "on";
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("salvar_despesa", {
    p: {
      id: texto(dados, "id"),
      categoria_id: texto(dados, "categoria"),
      descricao: texto(dados, "descricao"),
      valor: texto(dados, "valor"),
      observacao: texto(dados, "observacao"),
      comprovante_path: texto(dados, "comprovante_path"),
      paga,
      data_pagamento: paga ? texto(dados, "data_pagamento") : "",
      forma_id: paga ? texto(dados, "forma") : "",
      saiu_do_caixa: paga && dados.get("saiu_do_caixa") === "on",
      vencimento: paga ? "" : texto(dados, "vencimento"),
    },
  });
  if (error) return erroDoBanco(error, valores);
  refresh();
  return { sucesso: paga ? "Despesa lançada." : "Conta a pagar lançada." };
}

export async function pagarDespesa(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirGestao())) return { erro: "Só dono e gerente pagam despesas." };
  const valores = { valor: texto(dados, "valor"), data_pagamento: texto(dados, "data_pagamento") };
  const valor = lerValor(valores.valor);
  if (valor === null || valor <= 0) return { campos: { valor: "Informe o valor pago." }, valores };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("pagar_despesa", {
    p_id: texto(dados, "id"),
    p_valor: valor,
    p_data: valores.data_pagamento,
    p_forma: texto(dados, "forma"),
    p_saiu_do_caixa: dados.get("saiu_do_caixa") === "on",
  });
  if (error) return erroDoBanco(error, valores);
  refresh();
  return { sucesso: "Pagamento registrado." };
}

export async function cancelarDespesa(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono cancela despesas." };
  const motivo = texto(dados, "motivo");
  if (motivo.length < 3) return { campos: { motivo: "Informe o motivo." }, valores: { motivo } };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("cancelar_despesa", { p_id: texto(dados, "id"), p_motivo: motivo });
  if (error) return erroDoBanco(error, { motivo });
  refresh();
  return { sucesso: "Despesa cancelada." };
}

export async function salvarRecorrente(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirGestao())) return { erro: "Só dono e gerente cadastram recorrentes." };
  const valores = Object.fromEntries([...dados.entries()].map(([k, v]) => [k, String(v)]));
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("salvar_recorrente", {
    p: {
      id: texto(dados, "id") || null,
      categoria_id: texto(dados, "categoria"),
      descricao: texto(dados, "descricao"),
      valor: texto(dados, "valor"),
      dia_vencimento: texto(dados, "dia_vencimento"),
      valor_fixo: dados.get("valor_fixo") === "on",
      ativa: dados.get("editando") ? dados.get("ativa") === "on" : true,
    },
  });
  if (error) return erroDoBanco(error, valores);
  refresh();
  return { sucesso: "Recorrente salva." };
}

export async function salvarCategoria(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  if (!(await exigirGestao())) return { erro: "Só dono e gerente editam categorias." };
  const valores = { nome: texto(dados, "nome") };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("salvar_categoria", {
    p: {
      id: texto(dados, "id") || null,
      nome: valores.nome,
      grupo: texto(dados, "grupo") || "despesa",
      ativa: dados.get("editando") ? dados.get("ativa") === "on" : true,
    },
  });
  if (error) return erroDoBanco(error, valores);
  refresh();
  return { sucesso: "Categoria salva." };
}
