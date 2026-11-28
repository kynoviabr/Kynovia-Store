"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Package, Users } from "lucide-react";

const ITENS = [
  { href: "/inicio", rotulo: "Início", icone: Home },
  { href: "/produtos", rotulo: "Produtos", icone: Package },
  { href: "/equipe", rotulo: "Equipe", icone: Users },
];

export function Navegacao() {
  const caminho = usePathname();
  return (
    <nav aria-label="Principal" className="flex flex-col gap-1">
      {ITENS.map(({ href, rotulo, icone: Icone }) => {
        const ativo = caminho === href || caminho.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={ativo ? "page" : undefined}
            className={
              ativo
                ? "flex items-center gap-2 rounded-md bg-sidebar-primary px-3 py-2 text-sm font-medium text-sidebar-primary-foreground"
                : "flex items-center gap-2 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            }
          >
            <Icone className="size-4" aria-hidden />
            {rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
