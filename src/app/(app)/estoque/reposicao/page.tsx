import { redirect } from "next/navigation";

// A Reposição virou o relatório Recompra (M8), com cobertura escolhida e Excel por fornecedor.
export default function PaginaReposicao() {
  redirect("/relatorios?aba=recompra");
}
