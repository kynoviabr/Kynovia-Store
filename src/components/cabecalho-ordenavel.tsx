import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { hrefOrdem, type Ordem } from "@/lib/ordenacao";

// Cabeçalho de coluna que ordena a tabela. Clicar de novo inverte a direção.
// inicio: direção do primeiro clique (valores e datas começam do maior).
export function CabecalhoOrdenavel({
  coluna,
  rotulo,
  ordem,
  caminho,
  busca,
  inicio = "asc",
  direita,
  className,
}: {
  coluna: string;
  rotulo: string;
  ordem: Ordem;
  caminho: string;
  busca: Record<string, string | string[] | undefined>;
  inicio?: "asc" | "desc";
  direita?: boolean;
  className?: string;
}) {
  const ativa = ordem.coluna === coluna;
  const proxima = ativa ? (ordem.dir === "asc" ? "desc" : "asc") : inicio;
  const Icone = !ativa ? ChevronsUpDown : ordem.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead aria-sort={ativa ? (ordem.dir === "asc" ? "ascending" : "descending") : undefined} className={`${direita ? "text-right" : ""} ${className ?? ""}`}>
      <Link
        href={hrefOrdem(caminho, busca, { coluna, dir: proxima })}
        scroll={false}
        className={`group -mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:text-foreground ${ativa ? "text-foreground" : ""} ${direita ? "flex-row-reverse" : ""}`}
      >
        {rotulo}
        <Icone className={`size-3.5 shrink-0 ${ativa ? "" : "opacity-40 group-hover:opacity-80"}`} aria-hidden />
        <span className="sr-only">{ativa ? `, ordenado ${ordem.dir === "asc" ? "do menor para o maior" : "do maior para o menor"}` : ", ordenar"}</span>
      </Link>
    </TableHead>
  );
}
