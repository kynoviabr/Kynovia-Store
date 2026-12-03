"use client";

import { FileDown, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

// Imprimir e Salvar em PDF usam a impressão do navegador. Para o PDF, a pessoa escolhe
// "Salvar como PDF" no destino; o layout é o mesmo da folha A4.
export function BotoesRecibo() {
  return (
    <div className="nao-imprimir space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => window.print()}>
          <Printer aria-hidden />
          Imprimir
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          <FileDown aria-hidden />
          Salvar em PDF
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Para o PDF, escolha &quot;Salvar como PDF&quot; no destino da impressão.</p>
    </div>
  );
}
