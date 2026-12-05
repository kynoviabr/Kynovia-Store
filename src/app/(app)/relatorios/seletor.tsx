import Link from "next/link";
import {
  ArrowDownWideNarrow,
  Boxes,
  Hourglass,
  PackageX,
  Percent,
  RefreshCw,
  ShoppingBasket,
  Tag,
  TrendingUp,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { RolarAtivo } from "./rolar-ativo";

// Catálogo dos relatórios (docs/ux/modernizacao-ux-cx.md): cada um com ícone e uma frase do que responde.
// No desktop vira uma coluna fixa à esquerda; no celular e no tablet, uma faixa que rola de lado.
type Info = { nome: string; descricao: string; icone: LucideIcon };

export const VENDAS = {
  vendidos: {
    nome: "Mais vendidos",
    descricao: "O que mais vendeu, em valor ou unidades",
    icone: TrendingUp,
  },
  menos: {
    nome: "Menos vendidos",
    descricao: "O que vendeu pouco no período",
    icone: ArrowDownWideNarrow,
  },
  sem_saida: {
    nome: "Sem saída",
    descricao: "Parados há 30, 60 ou 90 dias",
    icone: PackageX,
  },
  margem: {
    nome: "Maior margem",
    descricao: "Onde está o lucro de cada venda",
    icone: Percent,
  },
  markup: {
    nome: "Maior markup",
    descricao: "Quanto o preço cobre o custo",
    icone: Tag,
  },
  juntos: {
    nome: "Comprados juntos",
    descricao: "Produtos que saem na mesma venda",
    icone: ShoppingBasket,
  },
} satisfies Record<string, Info>;

export const ESTOQUE = {
  valor: {
    nome: "Valor em estoque",
    descricao: "Quanto há na loja, ao custo e à venda",
    icone: Boxes,
  },
  giro_maior: {
    nome: "Maior giro",
    descricao: "O que vende rápido perto do estoque",
    icone: RefreshCw,
  },
  giro_menor: {
    nome: "Menor giro",
    descricao: "O que demora a sair da prateleira",
    icone: Hourglass,
  },
  recompra: {
    nome: "Recompra",
    descricao: "O que comprar e de qual fornecedor",
    icone: Truck,
  },
} satisfies Record<string, Info>;

export type Aba = keyof typeof VENDAS | keyof typeof ESTOQUE;
const INFO: Record<Aba, Info> = { ...VENDAS, ...ESTOQUE };
const GRUPOS: { titulo: string; abas: Aba[] }[] = [
  { titulo: "Vendas", abas: Object.keys(VENDAS) as Aba[] },
  { titulo: "Estoque", abas: Object.keys(ESTOQUE) as Aba[] },
];

export function SeletorRelatorios({
  aba,
  compacto = false,
}: {
  aba: Aba;
  compacto?: boolean;
}) {
  if (compacto)
    return (
      <nav aria-label="Relatórios">
        <RolarAtivo className="relative -mx-4 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 [scrollbar-width:none]">
          <div className="flex w-max items-center gap-1.5">
            {GRUPOS.map((g, i) => (
              <div key={g.titulo} className="flex items-center gap-1.5">
                {i > 0 && (
                  <span className="mx-1.5 h-5 w-px bg-border" aria-hidden />
                )}
                <span className="px-1 text-xs font-medium text-muted-foreground">
                  {g.titulo}
                </span>
                {g.abas.map((a) => {
                  const { nome, icone: Icone } = INFO[a];
                  const ativo = a === aba;
                  return (
                    <Link
                      key={a}
                      href={`/relatorios?aba=${a}`}
                      aria-current={ativo ? "page" : undefined}
                      className={[
                        "flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm whitespace-nowrap transition-colors duration-150",
                        ativo
                          ? "border-transparent bg-primary font-medium text-primary-foreground shadow-[0_6px_16px_-8px_hsl(243_100%_68%/0.8)]"
                          : "bg-card text-foreground/80 hover:bg-subtle hover:text-foreground",
                      ].join(" ")}
                    >
                      <Icone
                        className="size-4"
                        strokeWidth={1.75}
                        aria-hidden
                      />
                      {nome}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </RolarAtivo>
      </nav>
    );

  return (
    <nav
      aria-label="Relatórios"
      className="space-y-4 rounded-xl border bg-card p-2 shadow-card"
    >
      {GRUPOS.map((g) => (
        <div key={g.titulo} className="space-y-0.5">
          <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            {g.titulo}
          </p>
          {g.abas.map((a) => {
            const { nome, descricao, icone: Icone } = INFO[a];
            const ativo = a === aba;
            return (
              <Link
                key={a}
                href={`/relatorios?aba=${a}`}
                aria-current={ativo ? "page" : undefined}
                className={[
                  "group flex items-start gap-2.5 rounded-lg px-2 py-2 transition-colors duration-150",
                  ativo ? "bg-primary/8" : "hover:bg-subtle",
                ].join(" ")}
              >
                <span
                  className={[
                    "mt-px flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors",
                    ativo
                      ? "bg-primary text-primary-foreground shadow-[0_4px_12px_-4px_hsl(243_100%_68%/0.7)]"
                      : "bg-subtle text-muted-foreground group-hover:text-foreground",
                  ].join(" ")}
                >
                  <Icone
                    className="size-[15px]"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                </span>
                <span className="min-w-0">
                  <span
                    className={`block text-sm leading-5 ${ativo ? "font-medium text-foreground" : "text-foreground/85"}`}
                  >
                    {nome}
                  </span>
                  <span className="block text-xs leading-4 text-muted-foreground">
                    {descricao}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function CabecalhoRelatorio({ aba }: { aba: Aba }) {
  const { nome, descricao, icone: Icone } = INFO[aba];
  const grupo = aba in VENDAS ? "Vendas" : "Estoque";
  return (
    <header className="flex items-center gap-3.5 print:hidden">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
        <Icone className="size-5" strokeWidth={1.75} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">
          Relatório de {grupo.toLowerCase()}
        </p>
        <h1 className="font-heading text-xl leading-tight font-semibold tracking-tight sm:text-2xl">
          {nome}
        </h1>
        <p className="text-sm text-muted-foreground">{descricao}</p>
      </div>
    </header>
  );
}
