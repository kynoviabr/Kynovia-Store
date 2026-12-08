"use client";

import { Store } from "lucide-react";
import { useCasca } from "./contexto-casca";

// Topo do menu: logo e nome da loja. Sem logo, o ícone de loja na cor de destaque.
export function MarcaMenu({ nome, logoUrl }: { nome: string; logoUrl: string | null }) {
  const { recolhida } = useCasca();
  return (
    <div className={`flex min-w-0 items-center gap-2.5 ${recolhida ? "justify-center" : "px-2"}`}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={`Logo da ${nome}`} className="size-8 shrink-0 rounded-full object-cover ring-2 ring-sidebar-primary" />
      ) : (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground shadow-[0_6px_16px_-6px_var(--sidebar-glow),inset_0_1px_0_hsl(0_0%_100%/0.25)]">
          <Store className="size-4" strokeWidth={2} aria-hidden />
        </span>
      )}
      {!recolhida && <span className="truncate font-heading text-[15px] font-semibold tracking-tight">{nome}</span>}
    </div>
  );
}
