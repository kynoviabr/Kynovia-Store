"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgePercent,
  ChartColumn,
  ChartNoAxesCombined,
  HandCoins,
  Home,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Store,
  UserRound,
  Wallet,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCasca } from "./contexto-casca";

type Item = { href: string; rotulo: string; icone: LucideIcon; gestao?: boolean };
type Grupo = { titulo?: string; itens: Item[] };

// Menu agrupado (docs/ux/modernizacao-ux-cx.md, Fase 1). gestao: só dono e gerente.
export const GRUPOS: Grupo[] = [
  { itens: [{ href: "/inicio", rotulo: "Início", icone: Home }] },
  {
    titulo: "Vender",
    itens: [
      { href: "/pdv", rotulo: "PDV", icone: ShoppingCart },
      { href: "/vitrine", rotulo: "Vitrine", icone: Store },
      { href: "/vendas", rotulo: "Vendas", icone: Receipt },
    ],
  },
  {
    titulo: "Clientes",
    itens: [
      { href: "/clientes", rotulo: "Clientes", icone: UserRound },
      { href: "/fiado", rotulo: "Fiado", icone: HandCoins },
    ],
  },
  {
    titulo: "Catálogo e estoque",
    itens: [
      { href: "/produtos", rotulo: "Produtos", icone: Package },
      { href: "/estoque", rotulo: "Estoque", icone: Warehouse },
    ],
  },
  {
    titulo: "Financeiro",
    itens: [
      { href: "/comissoes", rotulo: "Comissões", icone: BadgePercent },
      { href: "/despesas", rotulo: "Despesas", icone: Wallet, gestao: true },
      { href: "/dre", rotulo: "DRE", icone: ChartColumn, gestao: true },
    ],
  },
  { titulo: "Análises", itens: [{ href: "/relatorios", rotulo: "Relatórios", icone: ChartNoAxesCombined, gestao: true }] },
];

export const CONFIGURACOES: Item = { href: "/configuracoes", rotulo: "Configurações", icone: Settings, gestao: true };

// Nome da tela atual, para a barra superior.
const OUTROS: Record<string, string> = { "/caixa": "Caixa" };
export function tituloDaRota(caminho: string) {
  const todos = [...GRUPOS.flatMap((g) => g.itens), CONFIGURACOES];
  const item = todos.find((i) => caminho === i.href || caminho.startsWith(`${i.href}/`));
  return item?.rotulo ?? Object.entries(OUTROS).find(([h]) => caminho.startsWith(h))?.[1] ?? "Kynovia Store";
}

function ativoEm(caminho: string, href: string) {
  return caminho === href || caminho.startsWith(`${href}/`);
}

// pendentes: perdas aguardando aprovação (só dono e gerente). vencidos: fiados vencidos.
export function Navegacao({
  pendentes = 0,
  vencidos = 0,
  papel,
}: {
  pendentes?: number;
  vencidos?: number;
  papel?: string;
}) {
  const caminho = usePathname();
  const { recolhida } = useCasca();
  const pode = (i: Item) => !i.gestao || papel !== "caixa";
  const contagem = (href: string) => (href === "/estoque" ? pendentes : href === "/fiado" ? vencidos : 0);
  const descricao = (href: string) => (href === "/estoque" ? "perdas pendentes" : "fiados vencidos");

  return (
    <nav aria-label="Principal" className="flex flex-1 flex-col gap-3">
      {GRUPOS.map((grupo, g) => {
        const itens = grupo.itens.filter(pode);
        if (!itens.length) return null;
        return (
          <div key={g} className="flex flex-col gap-0.5">
            {grupo.titulo &&
              (recolhida ? (
                <div className="mx-3 mb-1 h-px bg-sidebar-border/60" aria-hidden />
              ) : (
                <p className="px-3 pb-1 text-[11px] font-medium tracking-wide text-sidebar-foreground/45 uppercase">{grupo.titulo}</p>
              ))}
            {itens.map((item) => (
              <ItemMenu key={item.href} item={item} ativo={ativoEm(caminho, item.href)} recolhida={recolhida} contagem={contagem(item.href)} descricao={descricao(item.href)} />
            ))}
          </div>
        );
      })}
      {pode(CONFIGURACOES) && (
        <div className="mt-auto flex flex-col gap-0.5 border-t border-sidebar-border/60 pt-3">
          <ItemMenu item={CONFIGURACOES} ativo={ativoEm(caminho, CONFIGURACOES.href)} recolhida={recolhida} contagem={0} descricao="" />
        </div>
      )}
    </nav>
  );
}

function ItemMenu({ item, ativo, recolhida, contagem, descricao }: { item: Item; ativo: boolean; recolhida: boolean; contagem: number; descricao: string }) {
  const { href, rotulo, icone: Icone } = item;
  const link = (
    <Link
      href={href}
      aria-current={ativo ? "page" : undefined}
      aria-label={recolhida ? rotulo : undefined}
      className={[
        "group relative flex h-[34px] items-center gap-2.5 rounded-full text-sm transition-colors duration-150",
        recolhida ? "justify-center px-0" : "px-3",
        ativo
          ? "bg-sidebar-primary font-medium text-sidebar-primary-foreground shadow-[0_6px_18px_-6px_hsl(243_100%_68%/0.7),inset_0_1px_0_hsl(0_0%_100%/0.2)]"
          : "text-sidebar-foreground/75 hover:bg-white/8 hover:text-sidebar-foreground",
      ].join(" ")}
    >
      <Icone className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
      {!recolhida && <span className="truncate">{rotulo}</span>}
      {contagem > 0 &&
        (recolhida ? (
          <span className="absolute top-1 right-2 size-2 rounded-full bg-warning-bg ring-2 ring-sidebar">
            <span className="sr-only">
              {contagem} {descricao}
            </span>
          </span>
        ) : (
          <span className="ml-auto rounded-full bg-warning-bg px-1.5 text-xs font-medium text-warning tabular-nums">
            {contagem}
            <span className="sr-only"> {descricao}</span>
          </span>
        ))}
    </Link>
  );
  if (!recolhida) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{rotulo}</TooltipContent>
    </Tooltip>
  );
}
