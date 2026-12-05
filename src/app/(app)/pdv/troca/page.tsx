import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EstadoCarregando } from "@/components/estados";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DetalheTroca } from "@/lib/pdv";
import { carregarFormas, carregarLojaRecibo, carregarResumoCaixa } from "../dados";
import { AberturaCaixa } from "../../caixa/componentes";
import { Troca } from "./troca";

export default function PaginaTroca({ searchParams }: PageProps<"/pdv/troca">) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/pdv" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        PDV
      </Link>
      <header>
        <h1 className="text-2xl">Troca e devolução</h1>
        <p className="text-sm text-muted-foreground">Encontre a venda, marque o que voltou e escolha para onde vai o valor.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/pdv/troca">["searchParams"] }) {
  const sessao = await exigirLoja();
  const busca = await searchParams;
  const vendaId = (Array.isArray(busca.venda) ? busca.venda[0] : busca.venda) ?? "";
  const supabase = await criarClienteServidor();
  const [{ resumo }, formas, { loja }, detalhe] = await Promise.all([
    carregarResumoCaixa(),
    carregarFormas(),
    carregarLojaRecibo(),
    /^[0-9a-f-]{36}$/i.test(vendaId) ? supabase.rpc("detalhe_troca", { p_venda: vendaId }) : Promise.resolve({ data: null }),
  ]);
  if (!resumo) {
    return (
      <div className="space-y-3">
        <p className="text-sm">Abra o caixa para fazer a troca.</p>
        <AberturaCaixa />
      </div>
    );
  }
  return <Troca vendaInicial={(detalhe.data as unknown as DetalheTroca | null) ?? null} papel={sessao.papel} formas={formas} loja={loja} />;
}
