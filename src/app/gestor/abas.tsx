"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ChartColumn, House, Receipt, type LucideIcon } from "lucide-react";

const ABAS: { href: string; rotulo: string; icone: LucideIcon }[] = [
  { href: "/gestor", rotulo: "Hoje", icone: House },
  { href: "/gestor/vendas", rotulo: "Vendas", icone: Receipt },
  { href: "/gestor/avisos", rotulo: "Avisos", icone: Bell },
  { href: "/gestor/resumo", rotulo: "Resumo", icone: ChartColumn },
];

// Barra de abas fixa embaixo, como num app de celular. Camada flutuante: pode usar desfoque.
export function AbasGestor() {
  return <BarraAbas caminho={usePathname()} />;
}

// Sem o caminho (enquanto carrega), a barra aparece sem aba marcada.
export function BarraAbas({ caminho }: { caminho: string }) {
  return (
    <nav aria-label="Abas do app" className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
      <ul className="mx-auto grid h-16 max-w-xl grid-cols-4">
        {ABAS.map(({ href, rotulo, icone: Icone }) => {
          const ativa = href === "/gestor" ? caminho === href : caminho.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={ativa ? "page" : undefined}
                className={`flex h-full flex-col items-center justify-center gap-1 text-xs transition-colors ${ativa ? "font-medium text-primary" : "text-muted-foreground hover:text-foreground"}`}
              >
                <Icone className="size-5" strokeWidth={ativa ? 2.25 : 1.75} aria-hidden />
                {rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
