"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sairDaLista } from "../../actions";

export function ConfirmarSaida({ codigo, loja }: { codigo: string; loja: string }) {
  const [enviando, iniciar] = useTransition();
  const [resultado, setResultado] = useState<{ ok?: boolean; erro?: string } | null>(null);

  if (resultado?.ok) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-success/20 bg-success-bg px-4 py-3 text-sm font-medium text-success" role="status">
        <CheckCircle2 className="size-4 shrink-0" aria-hidden />
        Pronto. Você não vai mais receber e-mails da {loja}.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <Button className="w-full" disabled={enviando} onClick={() => iniciar(async () => setResultado(await sairDaLista(codigo)))}>
        {enviando && <Loader2 className="animate-spin" aria-hidden />}
        {enviando ? "Confirmando…" : "Não quero mais receber e-mails"}
      </Button>
      {resultado?.erro && (
        <p className="text-sm text-destructive" role="alert">
          {resultado.erro}
        </p>
      )}
    </div>
  );
}
