"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatarMoeda } from "@/lib/formatos";

// Recarrega os números do painel. O painel não atualiza sozinho.
export function BotaoAtualizar() {
  const router = useRouter();
  const [carregando, iniciar] = useTransition();
  return (
    <Button variant="outline" size="sm" disabled={carregando} onClick={() => iniciar(() => router.refresh())}>
      <RotateCw aria-hidden className={carregando ? "animate-spin" : undefined} />
      Atualizar
    </Button>
  );
}

const diaMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

// Vendas por dia do mês: uma série só, barras finas com o topo arredondado.
// Passar o mouse (ou focar com o teclado) mostra o dia e o valor.
export function GraficoVendas({ dias: ateHoje }: { dias: { dia: string; total: number }[] }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  // O eixo cobre o mês inteiro; os dias que ainda não chegaram ficam vazios.
  const inicio = new Date(`${ateHoje[0].dia}T12:00:00Z`);
  const ultimoDia = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 0)).getUTCDate();
  const dias = Array.from({ length: ultimoDia }, (_, i) => {
    const dia = `${ateHoje[0].dia.slice(0, 8)}${String(i + 1).padStart(2, "0")}`;
    return ateHoje.find((d) => d.dia === dia) ?? { dia, total: 0, futuro: true };
  });
  const maximo = Math.max(...dias.map((d) => Number(d.total)), 0);
  const escolhido = ativo === null ? null : dias[ativo];
  return (
    <figure className="space-y-2">
      <div className="flex h-5 items-baseline justify-between text-xs text-muted-foreground">
        <figcaption>Vendas por dia</figcaption>
        <span aria-live="polite" className="tabular-nums text-foreground">
          {escolhido ? `${diaMes(escolhido.dia)}: ${formatarMoeda(Number(escolhido.total))}` : `Maior dia: ${formatarMoeda(maximo)}`}
        </span>
      </div>
      <div className="flex h-32 items-end gap-0.5 border-b border-border" onMouseLeave={() => setAtivo(null)}>
        {dias.map((d, i) => {
          const total = Number(d.total);
          if ("futuro" in d) return <span key={d.dia} className="h-full min-w-0 flex-1" aria-hidden />;
          const altura = maximo > 0 ? Math.max((total / maximo) * 100, total > 0 ? 2 : 0) : 0;
          return (
            <button
              key={d.dia}
              type="button"
              aria-label={`${diaMes(d.dia)}: ${formatarMoeda(total)}`}
              className="group flex h-full min-w-0 flex-1 items-end focus-visible:outline-none"
              onMouseEnter={() => setAtivo(i)}
              onFocus={() => setAtivo(i)}
              onBlur={() => setAtivo(null)}
            >
              <span
                className={
                  ativo === i
                    ? "block w-full rounded-t-[4px] bg-primary-dark"
                    : "block w-full rounded-t-[4px] bg-primary group-focus-visible:bg-primary-dark"
                }
                style={{ height: `${altura}%` }}
              />
            </button>
          );
        })}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>{diaMes(dias[0].dia)}</span>
        <span>{diaMes(dias[dias.length - 1].dia)}</span>
      </div>
    </figure>
  );
}
