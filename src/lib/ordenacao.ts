// Ordenação por coluna nas tabelas (docs/ux/modernizacao-ux-cx.md, Fase 2, item 11).
// A ordem fica no endereço (?ordem=coluna&dir=asc), como os filtros, para o link poder ser compartilhado.

export type Direcao = "asc" | "desc";
export type Ordem<C extends string = string> = { coluna: C; dir: Direcao };
type Busca = Record<string, string | string[] | undefined>;

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

// inicio: direção de cada coluna quando o endereço não traz dir (ex.: seletor "Ordenar por").
export function lerOrdem<C extends string>(busca: Busca, colunas: readonly C[], padrao: Ordem<C>, inicio?: Partial<Record<C, Direcao>>): Ordem<C> {
  const coluna = um(busca.ordem) as C;
  if (!colunas.includes(coluna)) return padrao;
  const dir = um(busca.dir);
  return { coluna, dir: dir === "desc" || dir === "asc" ? dir : (inicio?.[coluna] ?? "asc") };
}

// Endereço com outra ordem, mantendo os filtros e voltando para a primeira página.
export function hrefOrdem(caminho: string, busca: Busca, ordem: Ordem): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(busca)) if (k !== "ordem" && k !== "dir" && k !== "pagina" && um(v)) p.set(k, um(v));
  p.set("ordem", ordem.coluna);
  p.set("dir", ordem.dir);
  return `${caminho}?${p}`;
}

const comparador = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

// Vazio fica sempre no fim, nas duas direções.
export function ordenar<T, C extends string>(linhas: readonly T[], ordem: Ordem<C>, valor: Record<C, (linha: T) => string | number | null | undefined>): T[] {
  const ler = valor[ordem.coluna];
  const sinal = ordem.dir === "asc" ? 1 : -1;
  return [...linhas].sort((a, b) => {
    const x = ler(a);
    const y = ler(b);
    if (x == null || x === "") return y == null || y === "" ? 0 : 1;
    if (y == null || y === "") return -1;
    return sinal * (typeof x === "number" && typeof y === "number" ? x - y : comparador.compare(String(x), String(y)));
  });
}
