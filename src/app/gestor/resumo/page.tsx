import Link from "next/link";
import { Suspense } from "react";
import { ExternalLink, SlidersHorizontal } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import type { GestorResumo, Numeros } from "@/lib/gestor";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Cartao, Comparacao, Secao } from "../componentes";

export const metadata = { title: "Resumo" };

// Resumo (M13): semana e mês, vendedores e últimos fechamentos do caixa.
export default function PaginaResumo() {
  return (
    <div className="space-y-5">
      <h1 className="text-xl">Resumo</h1>
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo />
      </Suspense>
      <nav aria-label="Mais opções" className="flex flex-col gap-2">
        <Button asChild variant="outline" className="justify-start">
          <Link href="/gestor/preferencias">
            <SlidersHorizontal aria-hidden />
            Preferências de aviso
          </Link>
        </Button>
        <Button asChild variant="outline" className="justify-start">
          <Link href="/">
            <ExternalLink aria-hidden />
            Abrir o sistema completo
          </Link>
        </Button>
      </nav>
    </div>
  );
}

function Periodo({ titulo, atual, anterior, contra, semBase }: { titulo: string; atual: Numeros; anterior: Numeros; contra: string; semBase: string }) {
  return (
    <Cartao className="space-y-2">
      <h3 className="text-sm text-muted-foreground">{titulo}</h3>
      <p className="font-heading text-2xl font-medium tabular-nums">{formatarMoeda(Number(atual.total))}</p>
      <Comparacao atual={Number(atual.total)} anterior={Number(anterior.total)} contra={contra} semBase={semBase} />
      <p className="text-xs text-muted-foreground tabular-nums">
        {atual.vendas} {Number(atual.vendas) === 1 ? "venda" : "vendas"} · ticket médio {formatarMoeda(Number(atual.ticket))}
      </p>
    </Cartao>
  );
}

async function Conteudo() {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("gestor_resumo");
  if (error || !data) return <EstadoErro titulo="Não foi possível carregar o resumo." />;
  const r = data as unknown as GestorResumo;
  const totalVendedores = r.vendedores.reduce((s, v) => s + Number(v.total), 0);

  return (
    <div className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-2">
        <Periodo titulo="Últimos 7 dias" atual={r.semana} anterior={r.semana_anterior} contra="que os 7 dias anteriores" semBase="Sem vendas nos 7 dias anteriores para comparar." />
        <Periodo titulo="Este mês" atual={r.mes} anterior={r.mes_anterior} contra="que o mês passado até hoje" semBase="Sem vendas no mês passado até hoje para comparar." />
      </div>

      <Secao titulo="Vendedores no mês">
        {r.vendedores.length ? (
          <Cartao className="p-0">
            <ul className="divide-y">
              {r.vendedores.map((v) => (
                <li key={v.nome} className="space-y-1.5 px-4 py-3 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium">{v.nome}</span>
                    <span className="tabular-nums">{formatarMoeda(Number(v.total))}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle" aria-hidden>
                      <div className="h-full rounded-full bg-primary" style={{ width: `${totalVendedores ? (Number(v.total) / totalVendedores) * 100 : 0}%` }} />
                    </div>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {v.vendas} {v.vendas === 1 ? "venda" : "vendas"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </Cartao>
        ) : (
          <EstadoVazio titulo="Nenhuma venda no mês ainda." />
        )}
      </Secao>

      <Secao titulo="Últimos fechamentos de caixa" id="fechamentos">
        {r.fechamentos.length ? (
          <Cartao className="p-0">
            <ul className="divide-y">
              {r.fechamentos.map((f) => {
                const dif = Number(f.diferenca);
                return (
                  <li key={f.id} className="px-4 py-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="font-medium">{formatarDataHora(f.fechado_em)}</span>
                      <span
                        className={`rounded-md px-1.5 text-xs font-medium tabular-nums ${dif === 0 ? "bg-success-bg text-success" : "bg-danger-bg text-destructive"}`}
                      >
                        {dif === 0 ? "Sem diferença" : `Diferença ${formatarMoeda(dif)}`}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Esperado {formatarMoeda(Number(f.esperado))} · contado {formatarMoeda(Number(f.contado))}
                      {f.fechado_por ? ` · ${f.fechado_por}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          </Cartao>
        ) : (
          <EstadoVazio titulo="Nenhum caixa fechado ainda." />
        )}
      </Secao>
    </div>
  );
}
