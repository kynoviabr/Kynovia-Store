"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { baixarCsv } from "@/lib/planilha";

// Botão "Baixar planilha" (CSV com ponto e vírgula) para relatórios montados no servidor.
export function BaixarPlanilha({ nome, cabecalho, linhas }: { nome: string; cabecalho: string[]; linhas: string[][] }) {
  return (
    <Button variant="outline" size="sm" disabled={!linhas.length} onClick={() => baixarCsv(nome, cabecalho, linhas)}>
      <Download aria-hidden />
      Baixar planilha
    </Button>
  );
}
