"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight } from "lucide-react";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarValor, type TipoColuna, type Valor } from "@/lib/relatorios";

export type { TipoColuna, Valor };

// Lista dos relatórios (M8): ordenável pelas colunas e com linhas que abrem (tamanhos do produto).
// Na impressão, todas as linhas aparecem abertas.

export type ColunaRelatorio = { chave: string; rotulo: string; tipo: TipoColuna; dica?: string };
export type LinhaRelatorio = {
  id: string;
  celulas: Record<string, Valor>;
  link?: string;
  selo?: string;
  marcada?: string;
  filhos?: LinhaRelatorio[];
};

export function TabelaRelatorio({
  colunas,
  linhas,
  ordemInicial,
  rodape,
  rotuloFilhos = "tamanhos",
}: {
  colunas: ColunaRelatorio[];
  linhas: LinhaRelatorio[];
  ordemInicial?: { chave: string; sentido: "asc" | "desc" };
  rodape?: Record<string, Valor>;
  rotuloFilhos?: string;
}) {
  const [ordem, setOrdem] = useState(ordemInicial);
  const [abertas, setAbertas] = useState<Set<string>>(new Set());

  const ordenadas = useMemo(() => {
    if (!ordem) return linhas;
    const col = colunas.find((c) => c.chave === ordem.chave);
    const sinal = ordem.sentido === "asc" ? 1 : -1;
    return [...linhas].sort((a, b) => {
      const x = a.celulas[ordem.chave];
      const y = b.celulas[ordem.chave];
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      if (col?.tipo === "texto") return String(x).localeCompare(String(y), "pt-BR") * sinal;
      if (col?.tipo === "data") return String(x).localeCompare(String(y)) * sinal;
      return (Number(x) - Number(y)) * sinal;
    });
  }, [linhas, ordem, colunas]);

  function ordenar(chave: string, tipo: TipoColuna) {
    setOrdem((o) =>
      o?.chave === chave ? { chave, sentido: o.sentido === "asc" ? "desc" : "asc" } : { chave, sentido: tipo === "texto" ? "asc" : "desc" },
    );
  }

  const alinhar = (t: TipoColuna) => (t === "texto" || t === "data" ? "" : "text-right tabular-nums");
  const temFilhos = linhas.some((l) => (l.filhos?.length ?? 0) > 1);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {temFilhos && (
            <TableHead className="w-8 print:hidden">
              <span className="sr-only">Abrir {rotuloFilhos}</span>
            </TableHead>
          )}
          {colunas.map((c) => {
            const ativa = ordem?.chave === c.chave;
            return (
              <TableHead
                key={c.chave}
                className={alinhar(c.tipo)}
                aria-sort={ativa ? (ordem?.sentido === "asc" ? "ascending" : "descending") : "none"}
              >
                <button
                  type="button"
                  className="inline-flex items-center gap-1 hover:text-foreground print:pointer-events-none"
                  onClick={() => ordenar(c.chave, c.tipo)}
                  title={c.dica}
                >
                  {c.rotulo}
                  {ativa &&
                    (ordem?.sentido === "asc" ? (
                      <ArrowUp className="size-3 print:hidden" aria-hidden />
                    ) : (
                      <ArrowDown className="size-3 print:hidden" aria-hidden />
                    ))}
                </button>
              </TableHead>
            );
          })}
        </TableRow>
      </TableHeader>
      <TableBody>
        {ordenadas.map((l) => {
          const aberta = abertas.has(l.id);
          const filhos = (l.filhos?.length ?? 0) > 1 ? l.filhos! : [];
          return (
            <Fragment key={l.id}>
              <TableRow className="break-inside-avoid">
                {temFilhos && (
                  <TableCell className="w-8 print:hidden">
                    {filhos.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={aberta}
                        aria-label={aberta ? `Fechar ${rotuloFilhos}` : `Abrir ${rotuloFilhos}`}
                        className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                        onClick={() =>
                          setAbertas((s) => {
                            const n = new Set(s);
                            if (n.has(l.id)) n.delete(l.id);
                            else n.add(l.id);
                            return n;
                          })
                        }
                      >
                        {aberta ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                      </button>
                    )}
                  </TableCell>
                )}
                {colunas.map((c, i) => (
                  <TableCell key={c.chave} className={i === 0 ? "whitespace-normal" : alinhar(c.tipo)}>
                    {i === 0 && l.link ? (
                      <Link href={l.link} className="font-medium hover:underline">
                        {formatarValor(l.celulas[c.chave], c.tipo)}
                      </Link>
                    ) : i === 0 ? (
                      <span className="font-medium">{formatarValor(l.celulas[c.chave], c.tipo)}</span>
                    ) : (
                      formatarValor(l.celulas[c.chave], c.tipo)
                    )}
                    {i === 0 && l.selo && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium">{l.selo}</span>}
                    {i === 0 && l.marcada && <span className="ml-2 text-xs text-warning">{l.marcada}</span>}
                  </TableCell>
                ))}
              </TableRow>
              {filhos.map((f) => (
                <TableRow key={f.id} className={aberta ? "bg-muted/30" : "hidden bg-muted/30 print:table-row"}>
                  {temFilhos && <TableCell className="print:hidden" />}
                  {colunas.map((c, i) => (
                    <TableCell key={c.chave} className={i === 0 ? "pl-6 text-sm whitespace-normal text-muted-foreground" : `${alinhar(c.tipo)} text-sm`}>
                      {formatarValor(f.celulas[c.chave], c.tipo)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </Fragment>
          );
        })}
      </TableBody>
      {rodape && (
        <TableFooter>
          <TableRow>
            {temFilhos && <TableCell className="print:hidden" />}
            {colunas.map((c, i) => (
              <TableCell key={c.chave} className={i === 0 ? "" : alinhar(c.tipo)}>
                {i === 0 ? "Total" : rodape[c.chave] === undefined ? "" : formatarValor(rodape[c.chave], c.tipo)}
              </TableCell>
            ))}
          </TableRow>
        </TableFooter>
      )}
    </Table>
  );
}
