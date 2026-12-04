"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ativarFormaPagamento } from "@/app/(app)/pdv/actions";

const AJUDA: Record<string, string> = {
  fiado: "O cliente leva agora e paga depois. Exige cliente com telefone na venda.",
  credito_loja: "Usado nas trocas. Fica sempre ligado.",
};

// Formas de pagamento que a loja aceita no PDV. Cada mudança é salva na hora.
export function FormasPagamento({ formas }: { formas: { id: string; nome: string; tipo: string; ativa: boolean }[] }) {
  const [ativas, setAtivas] = useState<Record<string, boolean>>(() => Object.fromEntries(formas.map((f) => [f.id, f.ativa])));
  const [salvando, setSalvando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  function mudar(id: string, valor: boolean) {
    const antes = ativas[id];
    setErro(null);
    setSalvando(id);
    setAtivas((a) => ({ ...a, [id]: valor }));
    iniciar(async () => {
      const r = await ativarFormaPagamento(id, valor).catch(() => ({ erro: "Sem conexão. Tente de novo." }));
      if (r.erro) {
        setAtivas((a) => ({ ...a, [id]: antes }));
        setErro(r.erro);
      }
      setSalvando(null);
    });
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y rounded-md border">
        {formas.map((f) => {
          const fixa = f.tipo === "credito_loja";
          return (
            <li key={f.id} className="flex items-start gap-3 px-3 py-2.5">
              <Checkbox
                id={`forma-${f.id}`}
                className="mt-0.5"
                checked={ativas[f.id]}
                disabled={fixa || salvando !== null}
                onCheckedChange={(v) => mudar(f.id, v === true)}
              />
              <div className="min-w-0 flex-1">
                <Label htmlFor={`forma-${f.id}`} className="font-normal">
                  {f.nome}
                </Label>
                {AJUDA[f.tipo] && <p className="text-xs text-muted-foreground">{AJUDA[f.tipo]}</p>}
              </div>
              <span className="text-xs text-muted-foreground" aria-live="polite">
                {salvando === f.id ? <Loader2 className="size-4 animate-spin" aria-label="Salvando" /> : ativas[f.id] ? "Ligada" : "Desligada"}
              </span>
            </li>
          );
        })}
      </ul>
      {erro && (
        <p role="alert" className="flex items-center gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" aria-hidden />
          {erro}
        </p>
      )}
    </div>
  );
}
