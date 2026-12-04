"use server";

import { refresh } from "next/cache";
import type { EstadoFormulario } from "@/components/formulario";
import { gravarDadosLoja, gravarEmailLoja } from "@/lib/dados-loja";
import { exigirLoja } from "@/lib/sessao";

// Configurações › Loja: as mesmas validações do assistente inicial, sem avançar etapa.

export async function atualizarDadosLoja(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono altera os dados da loja." };
  const falha = await gravarDadosLoja(dados);
  if (falha) return falha;
  refresh();
  return { sucesso: "Salvo." };
}

export async function atualizarEmailLoja(_: EstadoFormulario, dados: FormData): Promise<EstadoFormulario> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono altera o e-mail da loja." };
  const falha = await gravarEmailLoja(dados);
  if (falha) return falha;
  refresh();
  return { sucesso: "Salvo." };
}
