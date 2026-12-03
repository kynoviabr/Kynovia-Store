"use client";

import { BaixarPlanilha } from "@/components/baixar-planilha";

// Planilha do DRE para o contador: linha, mês e mês anterior.
export function BaixarDre({ nome, linhas }: { nome: string; linhas: string[][] }) {
  return <BaixarPlanilha nome={nome} cabecalho={["Linha", "Mês", "Mês anterior"]} linhas={linhas} />;
}
