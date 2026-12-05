"use client";

import Link from "next/link";
import { Bell, CheckCircle2, HandCoins, PackageMinus, PackageSearch, Receipt, Wallet, type LucideIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ItemAtencao } from "@/lib/atencao";

const ICONES: Record<ItemAtencao["chave"], LucideIcon> = {
  caixa: Wallet,
  contas: Receipt,
  fiados: HandCoins,
  perdas: PackageMinus,
  minimo: PackageSearch,
};

// Sino da barra superior: o que precisa de atenção na loja, em qualquer tela.
export function CentralAtencao({ itens }: { itens: ItemAtencao[] | null }) {
  const total = itens?.length ?? 0;
  const grave = itens?.some((i) => i.grave);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="relative flex size-9 items-center justify-center rounded-full text-foreground/75 transition-colors outline-none hover:bg-subtle hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 data-[state=open]:bg-subtle"
        aria-label={total ? `Avisos: ${total} ${total === 1 ? "item precisa" : "itens precisam"} de atenção` : "Avisos: tudo em dia"}
      >
        <Bell className="size-[18px]" strokeWidth={1.75} aria-hidden />
        {total > 0 && (
          <span
            className={[
              "absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none font-semibold tabular-nums ring-2 ring-white",
              grave ? "bg-destructive text-white" : "bg-warning text-white",
            ].join(" ")}
            aria-hidden
          >
            {total}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[22rem] max-w-[calc(100vw-2rem)] p-1.5">
        <DropdownMenuLabel className="px-2 pt-1 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Precisa da sua atenção</DropdownMenuLabel>
        {itens === null ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">Não foi possível carregar os avisos. Atualize a página para tentar de novo.</p>
        ) : total === 0 ? (
          <p className="flex items-center gap-2 px-2 py-3 text-sm text-success">
            <CheckCircle2 className="size-4" aria-hidden />
            Tudo em dia.
          </p>
        ) : (
          itens.map((i, k) => {
            const Icone = ICONES[i.chave];
            return (
              <div key={i.chave}>
                {k > 0 && <DropdownMenuSeparator className="mx-2" />}
                <DropdownMenuItem asChild className="items-start gap-2.5 rounded-lg px-2 py-2">
                  <Link href={i.href}>
                    <span
                      className={`mt-px flex size-7 shrink-0 items-center justify-center rounded-lg ${i.grave ? "bg-danger-bg text-destructive" : "bg-warning-bg text-warning"}`}
                    >
                      <Icone className="size-[15px]" strokeWidth={1.75} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm leading-5 whitespace-normal">{i.texto}</span>
                      <span className="block text-xs leading-4 font-medium text-primary">{i.acao} →</span>
                    </span>
                  </Link>
                </DropdownMenuItem>
              </div>
            );
          })
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
