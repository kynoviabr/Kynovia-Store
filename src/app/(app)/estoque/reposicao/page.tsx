import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, EstadoVazio, SemPermissao } from "@/components/estados";
import type { Reposicao } from "@/lib/painel";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { ListaReposicao } from "./lista";

// Reposição (M8): o que está abaixo do mínimo ou vai ficar, com a quantidade sugerida.
export default function PaginaReposicao() {
  return (
    <Suspense fallback={<EstadoCarregando linhas={5} />}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa")
    return <SemPermissao descricao="A reposição é de dono e gerente." link={{ href: "/estoque", texto: "Voltar para o estoque" }} />;
  const supabase = await criarClienteServidor();
  const [{ data, error }, { data: loja }] = await Promise.all([
    supabase.rpc("sugestao_reposicao", { p_dias: 30 }),
    supabase.from("lojas").select("nome").maybeSingle(),
  ]);
  if (error) return <EstadoErro titulo="Não foi possível montar a reposição." />;
  const itens = ((data ?? []) as unknown as Reposicao[]).map((r) => ({
    ...r,
    saldo_loja: Number(r.saldo_loja),
    saldo_outros: Number(r.saldo_outros),
    vendidos: Number(r.vendidos),
    sugerido: Number(r.sugerido),
    transferir: Number(r.transferir),
    comprar: Number(r.comprar),
    ultimo_custo: r.ultimo_custo === null ? null : Number(r.ultimo_custo),
  }));

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl">Reposição</h1>
        <p className="text-sm text-muted-foreground">
          Quanto comprar para cobrir 30 dias de venda e ainda ficar no mínimo. O que houver no depósito entra como transferência antes da compra.
        </p>
      </header>
      {itens.length === 0 ? (
        <EstadoVazio titulo="Nenhum produto abaixo do mínimo" descricao="Defina o mínimo de cada produto na tela de saldos para a reposição avisar." />
      ) : (
        <ListaReposicao itens={itens} loja={loja?.nome ?? ""} />
      )}
    </div>
  );
}
