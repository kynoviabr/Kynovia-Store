import type React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Paginação igual em todas as listas (Fase 2, item 11): quantos aparecem, de quantos, e Anterior/Próxima.
export function Paginacao({
  pagina,
  porPagina,
  total,
  href,
  nome,
  extra,
}: {
  pagina: number;
  porPagina: number;
  total: number;
  href: (pagina: number) => string;
  nome: [string, string];
  extra?: React.ReactNode;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const de = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const ate = Math.min(total, pagina * porPagina);
  const botao = "inline-flex h-8 items-center gap-1 rounded-full border bg-card px-3 text-sm shadow-card transition-colors";
  return (
    <nav aria-label="Páginas" className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="tabular-nums">{total > porPagina ? `${de}–${ate} de ${total} ${nome[1]}` : `${total} ${total === 1 ? nome[0] : nome[1]}`}</p>
        {extra}
      </div>
      {total > porPagina && (
        <div className="flex items-center gap-2">
          {pagina > 1 ? (
            <Link href={href(pagina - 1)} className={`${botao} text-foreground hover:bg-subtle`} rel="prev">
              <ChevronLeft className="size-4" aria-hidden />
              Anterior
            </Link>
          ) : (
            <span className={`${botao} opacity-50`} aria-disabled="true">
              <ChevronLeft className="size-4" aria-hidden />
              Anterior
            </span>
          )}
          <span className="tabular-nums">
            Página {pagina} de {paginas}
          </span>
          {pagina < paginas ? (
            <Link href={href(pagina + 1)} className={`${botao} text-foreground hover:bg-subtle`} rel="next">
              Próxima
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          ) : (
            <span className={`${botao} opacity-50`} aria-disabled="true">
              Próxima
              <ChevronRight className="size-4" aria-hidden />
            </span>
          )}
        </div>
      )}
    </nav>
  );
}
