"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { baixarCsv } from "@/lib/planilha";

// Planilha do DRE para o contador: linha, mês e mês anterior.
export function BaixarDre({ nome, linhas }: { nome: string; linhas: string[][] }) {
  return (
    <Button variant="outline" size="sm" onClick={() => baixarCsv(nome, ["Linha", "Mês", "Mês anterior"], linhas)}>
      <Download aria-hidden />
      Baixar planilha
    </Button>
  );
}
