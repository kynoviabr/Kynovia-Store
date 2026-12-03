"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgePercent, Home, Package, Receipt, ShoppingCart, UserRound, Users, Warehouse } from "lucide-react";

const ITENS = [
  { href: "/inicio", rotulo: "Início", icone: Home },
  { href: "/pdv", rotulo: "PDV", icone: ShoppingCart },
  { href: "/vendas", rotulo: "Vendas", icone: Receipt },
  { href: "/clientes", rotulo: "Clientes", icone: UserRound },
  { href: "/comissoes", rotulo: "Comissões", icone: BadgePercent },
  { href: "/produtos", rotulo: "Produtos", icone: Package },
  { href: "/estoque", rotulo: "Estoque", icone: Warehouse },
  { href: "/equipe", rotulo: "Equipe", icone: Users },
];

// pendentes: perdas aguardando aprovação (só para dono e gerente).
export function Navegacao({ pendentes = 0 }: { pendentes?: number }) {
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
            {href === "/estoque" && pendentes > 0 && (
              <span className="ml-auto rounded-full bg-warning-bg px-1.5 text-xs font-medium text-warning">
                {pendentes}
                <span className="sr-only"> perdas pendentes</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
