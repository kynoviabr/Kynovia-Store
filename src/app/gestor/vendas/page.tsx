import { connection } from "next/server";
import { Suspense } from "react";
import { CalendarDays } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatarData, formatarMoeda } from "@/lib/formatos";
import type { GestorVendas } from "@/lib/gestor";
import { hojeSP } from "@/lib/painel";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Atualizador } from "../atualizador";
import { Cartao, LinhaVenda } from "../componentes";

export const metadata = { title: "Vendas" };

// Vendas de um dia, da mais recente para a mais antiga (M13).
export default function PaginaVendas({ searchParams }: PageProps<"/gestor/vendas">) {
  return (
    <Suspense fallback={<EstadoCarregando linhas={5} />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ busca }: { busca: PageProps<"/gestor/vendas">["searchParams"] }) {
  const { dia: pedido } = await busca;
  await connection();
  const hoje = hojeSP();
  const dia = typeof pedido === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pedido) && pedido <= hoje ? pedido : hoje;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("gestor_vendas", { p_dia: dia });
  if (error || !data) return <EstadoErro titulo="Não foi possível carregar as vendas." />;
  const { vendas } = data as unknown as GestorVendas;
  const concluidas = vendas.filter((v) => v.estado === "concluida");
  const total = concluidas.reduce((s, v) => s + Number(v.total), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl">Vendas</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            {dia === hoje ? "Hoje" : formatarData(`${dia}T12:00:00Z`)} · {concluidas.length} {concluidas.length === 1 ? "venda" : "vendas"} · {formatarMoeda(total)}
          </p>
        </div>
      </div>
      <form className="flex items-end gap-2" action="/gestor/vendas">
        <div className="flex-1 space-y-1">
          <label htmlFor="dia" className="text-xs font-medium text-muted-foreground">
            Dia
          </label>
          <Input id="dia" name="dia" type="date" defaultValue={dia} max={hoje} />
        </div>
        <Button type="submit" variant="outline">
          <CalendarDays aria-hidden />
          Ver dia
        </Button>
      </form>
      {dia === hoje && <Atualizador geradoEm={new Date().toISOString()} />}
      {vendas.length ? (
        <Cartao className="p-0">
          <ul className="divide-y">
            {vendas.map((v) => (
              <LinhaVenda key={v.id} venda={v} />
            ))}
          </ul>
        </Cartao>
      ) : (
        <EstadoVazio titulo={dia === hoje ? "Nenhuma venda hoje ainda." : "Nenhuma venda neste dia."} />
      )}
    </div>
  );
}
