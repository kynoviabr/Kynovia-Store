import Link from "next/link";
import type { LucideIcon } from "lucide-react";

// Abas de uma área em pílulas (docs/ux/modernizacao-ux-cx.md): o mesmo visual das abas de Estoque.
// Quem chama diz qual está ativa; assim o componente serve no servidor e no cliente.
export type Aba = { href: string; rotulo: string; ativa: boolean; icone?: LucideIcon; contador?: number; descricaoContador?: string };

export function Abas({ itens, rotulo }: { itens: Aba[]; rotulo: string }) {
  return (
    <nav aria-label={rotulo} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] print:hidden">
      <div className="inline-flex items-center gap-1 rounded-full border bg-card p-1 shadow-card">
        {itens.map(({ href, rotulo: nome, ativa, icone: Icone, contador, descricaoContador }) => (
          <Link
            key={href}
            href={href}
            aria-current={ativa ? "page" : undefined}
            className={[
              "flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors duration-150",
              ativa
                ? "bg-primary font-medium text-primary-foreground shadow-[0_6px_16px_-8px_hsl(243_100%_68%/0.8),inset_0_1px_0_hsl(0_0%_100%/0.2)]"
                : "text-foreground/75 hover:bg-subtle hover:text-foreground",
            ].join(" ")}
          >
            {Icone && <Icone className="size-4" strokeWidth={1.75} aria-hidden />}
            {nome}
            {contador ? (
              <span className={`rounded-full px-1.5 text-xs font-medium tabular-nums ${ativa ? "bg-white/20 text-primary-foreground" : "bg-warning-bg text-warning"}`}>
                {contador}
                {descricaoContador && <span className="sr-only"> {descricaoContador}</span>}
              </span>
            ) : null}
          </Link>
        ))}
      </div>
    </nav>
  );
}
