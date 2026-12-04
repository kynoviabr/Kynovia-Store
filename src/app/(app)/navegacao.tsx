"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgePercent, ChartColumn, ChartNoAxesCombined, HandCoins, Home, Package, Receipt, ShoppingCart, Settings, Store, UserRound, Wallet, Warehouse } from "lucide-react";

const ITENS = [
  { href: "/inicio", rotulo: "Início", icone: Home },
  { href: "/pdv", rotulo: "PDV", icone: ShoppingCart },
  { href: "/vitrine", rotulo: "Vitrine", icone: Store },
  { href: "/vendas", rotulo: "Vendas", icone: Receipt },
  { href: "/clientes", rotulo: "Clientes", icone: UserRound },
  { href: "/fiado", rotulo: "Fiado", icone: HandCoins },
  { href: "/comissoes", rotulo: "Comissões", icone: BadgePercent },
  { href: "/despesas", rotulo: "Despesas", icone: Wallet, gestao: true },
  { href: "/dre", rotulo: "DRE", icone: ChartColumn, gestao: true },
  { href: "/relatorios", rotulo: "Relatórios", icone: ChartNoAxesCombined, gestao: true },
  { href: "/produtos", rotulo: "Produtos", icone: Package },
  { href: "/estoque", rotulo: "Estoque", icone: Warehouse },
];

// pendentes: perdas aguardando aprovação (só para dono e gerente). vencidos: fiados vencidos.
export function Navegacao({ pendentes = 0, vencidos = 0, papel }: { pendentes?: number; vencidos?: number; papel?: string }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Principal" className="flex flex-col gap-1">
      {ITENS.filter((i) => !("gestao" in i && i.gestao) || papel !== "caixa").map(({ href, rotulo, icone: Icone }) => {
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
            {href === "/fiado" && vencidos > 0 && (
              <span className="ml-auto rounded-full bg-warning-bg px-1.5 text-xs font-medium text-warning">
                {vencidos}
                <span className="sr-only"> fiados vencidos</span>
              </span>
            )}
          </Link>
        );
      })}
      {papel && papel !== "caixa" && (
        <div className="mt-3 border-t border-sidebar-border pt-3">
          <Link
            href="/configuracoes"
            aria-current={caminho === "/configuracoes" || caminho.startsWith("/configuracoes/") ? "page" : undefined}
            className={
              caminho === "/configuracoes" || caminho.startsWith("/configuracoes/")
                ? "flex items-center gap-2 rounded-md bg-sidebar-primary px-3 py-2 text-sm font-medium text-sidebar-primary-foreground"
                : "flex items-center gap-2 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            }
          >
            <Settings className="size-4" aria-hidden />
            Configurações
          </Link>
        </div>
      )}
    </nav>
  );
}
