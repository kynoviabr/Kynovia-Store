import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatarHora, formatarMoeda } from "@/lib/formatos";
import { formatarPct, variacaoPct } from "@/lib/painel";

// Peças das telas do app do gestor. Superfícies sólidas: é conteúdo operacional.

export function Secao({ titulo, acao, children, id }: { titulo: string; acao?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="space-y-2 scroll-mt-20">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-medium">{titulo}</h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

export function Cartao({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border bg-card p-4 shadow-card ${className}`}>{children}</div>;
}

export function Numero({ rotulo, valor, nota }: { rotulo: string; valor: ReactNode; nota?: ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-3 shadow-card">
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="font-heading text-xl font-medium tracking-tight tabular-nums">{valor}</dd>
      {nota && <dd className="text-xs text-muted-foreground">{nota}</dd>}
    </div>
  );
}

// "+12% que sábado passado": a cor acompanha o sinal, mas o texto sempre diz o sentido.
export function Comparacao({ atual, anterior, contra, semBase }: { atual: number; anterior: number; contra: string; semBase: string }) {
  const v = variacaoPct(atual, anterior);
  if (v === null) return <span className="text-xs text-muted-foreground">{semBase}</span>;
  const cor = v > 0 ? "text-success" : v < 0 ? "text-destructive" : "text-muted-foreground";
  return (
    <span className="text-xs text-muted-foreground">
      <span className={`font-medium tabular-nums ${cor}`}>
        {v > 0 ? "+" : v < 0 ? "−" : ""}
        {formatarPct(Math.abs(v))}
      </span>{" "}
      {v >= 0 ? "a mais" : "a menos"} {contra}
    </span>
  );
}

export function LinhaVenda({
  venda,
}: {
  venda: { id: string; numero: number; criada_em: string; total: number; vendedor: string | null; estado?: string; formas?: string | null };
}) {
  const cancelada = venda.estado === "cancelada";
  return (
    <li>
      <Link href={`/gestor/vendas/${venda.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-subtle">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-medium">
            Venda nº {venda.numero}
            {cancelada && <Badge variant="outline" className="border-destructive/40 text-destructive">Cancelada</Badge>}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {formatarHora(venda.criada_em)}
            {venda.vendedor ? ` · ${venda.vendedor}` : ""}
            {venda.formas ? ` · ${venda.formas}` : ""}
          </p>
        </div>
        <span className={`font-medium tabular-nums ${cancelada ? "text-muted-foreground line-through" : ""}`}>{formatarMoeda(Number(venda.total))}</span>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
