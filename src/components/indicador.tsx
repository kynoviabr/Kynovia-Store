import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

// Indicador (KPI) no padrão visual do app (docs/ux/modernizacao-ux-cx.md, seção 5A):
// cartão sólido que sobe 1 px no hover, rótulo pequeno, número grande e leve, nota e atalho opcionais.
// Com href, o cartão inteiro vira link. Usar dentro de um <dl>.
export function Indicador({
  rotulo,
  valor,
  icone: Icone,
  nota,
  alerta,
  acao,
  href,
  children,
}: {
  rotulo: string;
  valor: ReactNode;
  icone?: LucideIcon;
  nota?: ReactNode;
  alerta?: boolean;
  acao?: ReactNode;
  href?: string;
  children?: ReactNode;
}) {
  const conteudo = (
    <>
      <dt className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        {rotulo}
        {Icone && (
          <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${alerta ? "bg-warning-bg text-warning" : "bg-subtle text-muted-foreground"}`}>
            <Icone className="size-[15px]" strokeWidth={1.75} aria-hidden />
          </span>
        )}
      </dt>
      <dd className={`font-heading text-[22px] leading-tight font-medium tracking-tight tabular-nums sm:text-[26px] ${alerta ? "text-warning" : ""}`}>{valor}</dd>
      {nota && <dd className="-mt-0.5 text-xs text-muted-foreground tabular-nums">{nota}</dd>}
      {children && <dd className="mt-auto pt-1">{children}</dd>}
      {acao && <dd className="mt-auto pt-0.5 text-xs">{acao}</dd>}
    </>
  );
  const classe = "cartao-elevavel flex flex-col gap-1 rounded-xl border bg-card px-4 py-3.5 shadow-card break-inside-avoid print:shadow-none";
  if (href)
    return (
      <Link href={href} className={`${classe} hover:border-primary/30`}>
        {conteudo}
      </Link>
    );
  return <div className={classe}>{conteudo}</div>;
}

// Atalho pequeno dentro do indicador ("Ver recompra →").
export function AtalhoIndicador({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-primary hover:underline">
      {children} <span aria-hidden>→</span>
    </Link>
  );
}
