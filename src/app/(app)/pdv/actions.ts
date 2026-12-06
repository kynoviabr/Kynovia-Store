"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import type { EstadoFormulario } from "@/components/formulario";
import { mensagemDoErro } from "@/lib/erros";
import { lerValor, type ClienteBusca, type DetalheTroca, type ItemBusca, type ResultadoDevolucao } from "@/lib/pdv";
import type { LinkRecibo } from "@/lib/recibos";
import { obterLinkComQr } from "@/lib/recibos-servidor";
import { avisarGestores } from "@/lib/gestor-push";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Toda escrita do PDV passa por funções do banco, que conferem papel, caixa e valores.

function texto(dados: FormData, campo: string) {
  return String(dados.get(campo) ?? "").trim();
}

export async function buscarItensVenda(termo: string): Promise<ItemBusca[]> {
  await exigirLoja();
  const limpo = termo.trim().slice(0, 100);
  if (!limpo) return [];
  const supabase = await criarClienteServidor();
  const { data } = await supabase.rpc("buscar_itens_venda", { p_termo: limpo, p_limite: 10 });
  return (data ?? []).map((i) => ({ ...i, preco: Number(i.preco), saldo: Number(i.saldo), saldo_outros: Number(i.saldo_outros) }));
}

export async function buscarClientes(termo: string): Promise<ClienteBusca[]> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.rpc("buscar_clientes", { p_termo: termo.trim().slice(0, 100), p_limite: 10 });
  return (data ?? []).map((c) => ({ ...c, fiado_aberto: Number(c.fiado_aberto), credito: Number(c.credito) }));
}

export type DadosCliente = { id?: string; nome: string; telefone: string; email: string; cpf: string; aceita_email: boolean; aceita_whatsapp?: boolean };

export async function salvarCliente(dados: DadosCliente): Promise<{ id?: string; erro?: string; campo?: string }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("salvar_cliente", { p: dados });
  if (error) {
    const campo = {
      nome_invalido: "nome",
      telefone_invalido: "telefone",
      telefone_duplicado: "telefone",
      email_invalido: "email",
      cpf_invalido: "cpf",
      cpf_duplicado: "cpf",
    }[error.hint ?? ""];
    return { erro: mensagemDoErro(error), campo };
  }
  return { id: data };
}

export type DadosVenda = {
  id: string;
  cliente_id: string | null;
  vendedor_id: string | null;
  cpf_nota: string;
  aceita_email: boolean;
  // Consentimento de WhatsApp (M19): fica no cliente, não na venda.
  aceita_whatsapp?: boolean;
  desconto_venda: string;
  pin: string;
  // Vitrine: carrinho que deu origem à venda; o banco o apaga ao finalizar.
  carrinho_id?: string | null;
  itens: { variacao_id: string; quantidade: number; desconto: string; presente: boolean }[];
  pagamentos: { forma_id: string; valor: string; parcelas: number; vencimento: string }[];
};

export type ResultadoVenda = { id: string; numero: number; total: number; troco: number; avisos: string[] };
// Links do recibo digital (M5): o da venda e, com item de presente, o do recibo de troca.
export type LinksVenda = { venda: LinkRecibo | null; troca: LinkRecibo | null };

export async function finalizarVenda(
  dados: DadosVenda,
): Promise<{ venda?: ResultadoVenda; links?: LinksVenda; erro?: string; precisaPin?: boolean; indice?: number }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { aceita_whatsapp, ...venda } = dados;
  const { data, error } = await supabase.rpc("finalizar_venda", { p: venda });
  if (error) {
    return {
      erro: mensagemDoErro(error),
      precisaPin: error.hint === "liberacao_necessaria" || error.hint === "pin_invalido",
      indice: error.details && /^\d+$/.test(error.details) ? Number(error.details) : undefined,
    };
  }
  const r = data as unknown as ResultadoVenda;
  // Avisos do app do gestor (M13): depois da resposta, sem atrasar a venda.
  after(async () => {
    await avisarGestores("venda", r.id);
    await avisarGestores("desconto", r.id);
  });
  // Grava o consentimento antes de a conclusão pedir o recibo automático. Falha aqui não desfaz a venda.
  if (dados.cliente_id && aceita_whatsapp !== undefined) {
    await supabase.rpc("definir_whatsapp_cliente", { p_cliente: dados.cliente_id, p_aceita: aceita_whatsapp });
  }
  // O link não pode travar a venda: se falhar, a conclusão aparece sem ele.
  const presente = dados.itens.some((i) => i.presente);
  const [linkVenda, linkTroca] = await Promise.all([
    obterLinkComQr(supabase, { tipo: "venda", venda: r.id }).catch(() => null),
    presente ? obterLinkComQr(supabase, { tipo: "troca", venda: r.id }).catch(() => null) : null,
  ]);
  return { venda: { ...r, total: Number(r.total), troco: Number(r.troco) }, links: { venda: linkVenda, troca: linkTroca } };
}

// ---------------------------------------------------------------------------
// Caixa
// ---------------------------------------------------------------------------

export async function abrirCaixa(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  await exigirLoja();
  const fundo = lerValor(texto(dados, "fundo") || "0");
  if (fundo === null || fundo < 0) return { campos: { fundo: "Informe o fundo de troco, zero ou mais." }, valores: { fundo: texto(dados, "fundo") } };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("abrir_caixa", { p_fundo: fundo });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return { sucesso: "Caixa aberto." };
}

export async function movimentarCaixa(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  await exigirLoja();
  const valores = { valor: texto(dados, "valor"), motivo: texto(dados, "motivo") };
  const valor = lerValor(valores.valor);
  const campos: Record<string, string> = {};
  if (valor === null || valor <= 0) campos.valor = "Informe um valor maior que zero.";
  if (valores.motivo.length < 3) campos.motivo = "Informe o motivo.";
  if (Object.keys(campos).length) return { campos, valores };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("movimentar_caixa", {
    p_tipo: texto(dados, "tipo") === "sangria" ? "sangria" : "suprimento",
    p_valor: valor as number,
    p_motivo: valores.motivo,
  });
  if (error?.hint === "sangria_maior") return { campos: { valor: error.message }, valores };
  if (error) return { erro: mensagemDoErro(error), valores };
  refresh();
  return { sucesso: texto(dados, "tipo") === "sangria" ? "Sangria registrada." : "Suprimento registrado." };
}

export async function fecharCaixa(
  _: EstadoFormulario & { resultado?: { esperado: number; contado: number; diferenca: number } },
  dados: FormData,
): Promise<EstadoFormulario & { resultado?: { esperado: number; contado: number; diferenca: number } }> {
  const sessao = await exigirLoja();
  const contado = lerValor(texto(dados, "contado"));
  if (contado === null || contado < 0) return { campos: { contado: "Informe o dinheiro contado." }, valores: { contado: texto(dados, "contado") } };
  const supabase = await criarClienteServidor();
  // O id do caixa aberto, para o aviso de fechamento do app do gestor.
  const { data: aberto } = await supabase.from("caixas").select("id").eq("loja_id", sessao.lojaId).eq("estado", "aberto").maybeSingle();
  const { data, error } = await supabase.rpc("fechar_caixa", { p_contado: contado });
  if (error) return { erro: mensagemDoErro(error) };
  if (aberto?.id) after(() => avisarGestores("fechamento", aberto.id));
  const r = data as { esperado: number; contado: number; diferenca: number };
  return { sucesso: "Caixa fechado.", resultado: { esperado: Number(r.esperado), contado: Number(r.contado), diferenca: Number(r.diferenca) } };
}

// ---------------------------------------------------------------------------
// Venda e fiado
// ---------------------------------------------------------------------------

export async function cancelarVenda(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return { erro: "Só dono e gerente cancelam venda." };
  const motivo = texto(dados, "motivo");
  if (motivo.length < 3) return { campos: { motivo: "Informe o motivo do cancelamento." }, valores: { motivo } };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("cancelar_venda", { p_id: texto(dados, "id"), p_motivo: motivo });
  if (error) return { erro: mensagemDoErro(error), valores: { motivo } };
  const id = texto(dados, "id");
  after(() => avisarGestores("cancelamento", id));
  refresh();
  return { sucesso: "Venda cancelada. O estoque foi devolvido." };
}

export async function receberFiado(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  await exigirLoja();
  const valores = { valor: texto(dados, "valor"), forma: texto(dados, "forma") };
  const valor = lerValor(valores.valor);
  if (valor === null || valor <= 0) return { campos: { valor: "Informe o valor recebido." }, valores };
  if (!valores.forma) return { campos: { forma: "Escolha como o cliente pagou." }, valores };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("receber_fiado", { p_fiado: texto(dados, "fiado"), p_forma: valores.forma, p_valor: valor });
  if (error?.hint === "valor_invalido") return { campos: { valor: error.message }, valores };
  if (error) return { erro: mensagemDoErro(error), valores };
  refresh();
  return { sucesso: "Recebimento registrado." };
}

// ---------------------------------------------------------------------------
// Configuração
// ---------------------------------------------------------------------------

export async function configurarPdv(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono configura o PDV." };
  const limite = texto(dados, "limite_desconto");
  const taxas = [...dados.keys()].filter((k) => k.startsWith("taxa:")).map((k) => ({ id: k.slice(5), taxa: texto(dados, k) || "0" }));
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("configurar_pdv", { p: { limite_desconto: limite, prazo_troca: texto(dados, "prazo_troca"), taxas } });
  if (error?.hint === "limite_invalido") return { campos: { limite_desconto: error.message } };
  if (error?.hint === "prazo_invalido") return { campos: { prazo_troca: error.message } };
  if (error?.hint === "taxa_invalida") return { campos: { [`taxa:${error.details}`]: error.message } };
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return { sucesso: "Configuração salva." };
}

export async function definirPin(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return { erro: "Só dono e gerente têm PIN." };
  const pin = texto(dados, "pin");
  if (!/^\d{4,6}$/.test(pin)) return { campos: { pin: "Use de 4 a 6 números." } };
  if (pin !== texto(dados, "confirmacao")) return { campos: { confirmacao: "Os dois PINs não são iguais." } };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("definir_pin", { p_pin: pin });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return { sucesso: "PIN salvo." };
}

// ---------------------------------------------------------------------------
// Troca e devolução (M9)
// ---------------------------------------------------------------------------

export type VendaTroca = { id: string; numero: number; criada_em: string; total: number; cliente: string | null; estado: string };

export async function buscarVendasTroca(numero: number | null, cliente: string | null): Promise<VendaTroca[]> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.rpc("buscar_vendas_troca", {
    p_numero: (numero ?? undefined) as number,
    p_cliente: (cliente ?? undefined) as string,
  });
  return (data ?? []).map((v) => ({ ...v, total: Number(v.total) }));
}

export async function detalheTroca(venda: string): Promise<DetalheTroca | null> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.rpc("detalhe_troca", { p_venda: venda });
  return (data as unknown as DetalheTroca | null) ?? null;
}

export type DadosDevolucao = {
  id: string;
  venda_id: string;
  cliente_id: string | null;
  destino: "credito" | "reembolso";
  forma_reembolso: string | null;
  pin: string;
  observacao: string;
  itens: { item_id: number; quantidade: number; estado: "lacrado" | "defeito" }[];
};

export async function registrarDevolucao(
  dados: DadosDevolucao,
): Promise<{ resultado?: ResultadoDevolucao; link?: LinkRecibo | null; erro?: string; precisaPin?: boolean }> {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("registrar_devolucao", { p: dados });
  if (error) {
    return { erro: mensagemDoErro(error), precisaPin: error.hint === "liberacao_necessaria" || error.hint === "pin_invalido" };
  }
  const r = data as unknown as ResultadoDevolucao;
  const link = await obterLinkComQr(supabase, { tipo: "devolucao", venda: dados.venda_id, devolucao: r.id }).catch(() => null);
  refresh();
  return {
    link,
    resultado: {
      ...r,
      valor: Number(r.valor),
      fiado: Number(r.fiado),
      credito: Number(r.credito),
      reembolso: Number(r.reembolso),
      saldo_credito: Number(r.saldo_credito ?? 0),
    },
  };
}

export async function ajustarCredito(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono ajusta o crédito." };
  const valores = { valor: texto(dados, "valor"), motivo: texto(dados, "motivo") };
  const negativo = valores.valor.trim().startsWith("-");
  const numero = lerValor(valores.valor.replace("-", ""));
  if (numero === null || numero === 0) return { campos: { valor: "Informe o valor. Use - para tirar crédito." }, valores };
  if (valores.motivo.length < 3) return { campos: { motivo: "Informe o motivo." }, valores };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("ajustar_credito", {
    p_cliente: texto(dados, "cliente"),
    p_valor: negativo ? -numero : numero,
    p_motivo: valores.motivo,
  });
  if (error?.hint === "saldo_negativo") return { campos: { valor: error.message }, valores };
  if (error) return { erro: mensagemDoErro(error), valores };
  refresh();
  return { sucesso: "Crédito ajustado." };
}

// Liga ou desliga uma forma de pagamento da loja (só o dono). O banco confere as regras.
export async function ativarFormaPagamento(forma: string, ativa: boolean): Promise<{ erro?: string }> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono escolhe as formas de pagamento." };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("ativar_forma_pagamento", { p_forma: forma, p_ativa: ativa });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return {};
}
