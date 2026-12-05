"use client";

import { Ellipsis, Loader2, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type AcaoLinha = { rotulo: string; icone: LucideIcon; aoEscolher: () => void; destrutiva?: boolean };

// Ações secundárias de uma linha de tabela, num menu "⋯" (Fase 2, item 11).
// A ação principal da linha (ex.: Pagar) continua como botão visível.
// modal={false}: a janela de confirmação abre depois que o menu fecha, sem travar o foco.
export function MenuAcoesLinha({ rotulo, acoes, carregando }: { rotulo: string; acoes: AcaoLinha[]; carregando?: boolean }) {
  const comuns = acoes.filter((a) => !a.destrutiva);
  const destrutivas = acoes.filter((a) => a.destrutiva);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-subtle hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-50 data-[state=open]:bg-subtle data-[state=open]:text-foreground"
        aria-label={`Mais ações: ${rotulo}`}
        disabled={carregando}
      >
        {carregando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Ellipsis className="size-4" aria-hidden />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {comuns.map(({ rotulo: r, icone: Icone, aoEscolher }) => (
          <DropdownMenuItem key={r} onSelect={aoEscolher}>
            <Icone aria-hidden />
            {r}
          </DropdownMenuItem>
        ))}
        {comuns.length > 0 && destrutivas.length > 0 && <DropdownMenuSeparator />}
        {destrutivas.map(({ rotulo: r, icone: Icone, aoEscolher }) => (
          <DropdownMenuItem key={r} variant="destructive" onSelect={aoEscolher}>
            <Icone aria-hidden />
            {r}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
