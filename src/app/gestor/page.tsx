import Link from "next/link";
import { Suspense } from "react";
import { Wallet } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { formatarData, formatarDataHora, formatarHora, formatarMoeda } from "@/lib/formatos";
import type { GestorHoje } from "@/lib/gestor";
import { chavePublicaPush } from "@/lib/gestor-push";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Atualizador } from "./atualizador";
import { Cartao, Comparacao, LinhaVenda, Numero, Secao } from "./componentes";
import { CartaoInstalacao } from "./instalacao";

export const metadata = { title: "Hoje" };

const mesmoDia = (a: string, b: Date) => formatarData(a) === formatarData(b);

// Hoje (M13): como está o dia da loja.
export default function PaginaHoje() {
  return (
    <Suspense fallback={<EstadoCarregando linhas={4} />}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("gestor_hoje");
  if (error || !data) return <EstadoErro titulo="Não foi possível carregar o dia." />;
  const d = data as unknown as GestorHoje;
  const agora = new Date();
  // Mesmo dia da semana passada, até o mesmo horário.
  const diaSemana = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "America/Sao_Paulo" }).format(agora).replace("-feira", "");
  const passado = diaSemana === "sábado" || diaSemana === "domingo" ? `que ${diaSemana} passado` : `que ${diaSemana} passada`;

  return (
    <div className="space-y-5">
      <CartaoInstalacao chavePublica={chavePublicaPush()} />
      <Atualizador geradoEm={agora.toISOString()} />

      <section aria-label="Números de hoje" className="space-y-2">
        <dl className="grid grid-cols-2 gap-2">
          <div className="col-span-2 rounded-xl border bg-card p-4 shadow-card">
            <dt className="text-xs text-muted-foreground">Vendido hoje</dt>
            <dd className="font-heading text-3xl font-medium tracking-tight tabular-nums">{formatarMoeda(Number(d.hoje.total))}</dd>
            <dd>
              <Comparacao
                atual={Number(d.hoje.total)}
                anterior={Number(d.anterior.total)}
                contra={`${passado} até ${formatarHora(agora)}`}
                semBase={`Sem vendas ${passado} até ${formatarHora(agora)} para comparar.`}
              />
            </dd>
          </div>
          <Numero rotulo="Vendas" valor={d.hoje.vendas} />
          <Numero rotulo="Ticket médio" valor={formatarMoeda(Number(d.hoje.ticket))} />
        </dl>
      </section>

      <Secao titulo="Caixa">
        <Cartao className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-muted-foreground">
            <Wallet className="size-4" aria-hidden />
          </span>
          {d.caixa ? (
            <div className="text-sm">
              <p className="font-medium">
                Aberto desde {mesmoDia(d.caixa.aberto_em, agora) ? formatarHora(d.caixa.aberto_em) : formatarDataHora(d.caixa.aberto_em)}
                {d.caixa.aberto_por ? ` por ${d.caixa.aberto_por}` : ""}
              </p>
              <p className="text-muted-foreground">
                Esperado na gaveta: <span className="tabular-nums">{formatarMoeda(Number(d.caixa.dinheiro))}</span>
              </p>
            </div>
          ) : (
            <div className="text-sm">
              <p className="font-medium">Caixa fechado</p>
              {d.ultimo_fechamento && (
                <p className="text-muted-foreground">
                  Último fechamento {mesmoDia(d.ultimo_fechamento.fechado_em, agora) ? `às ${formatarHora(d.ultimo_fechamento.fechado_em)}` : `em ${formatarDataHora(d.ultimo_fechamento.fechado_em)}`}
                  {d.ultimo_fechamento.fechado_por ? ` por ${d.ultimo_fechamento.fechado_por}` : ""}
                  {Number(d.ultimo_fechamento.diferenca) !== 0 && (
                    <>
                      {" · "}
                      <span className="font-medium text-destructive tabular-nums">diferença {formatarMoeda(Number(d.ultimo_fechamento.diferenca))}</span>
                    </>
                  )}
                </p>
              )}
            </div>
          )}
        </Cartao>
      </Secao>

      <Secao titulo="Formas de pagamento">
        {d.formas.length ? (
          <Cartao className="p-0">
            <ul className="divide-y">
              {d.formas.map((f) => (
                <li key={f.nome} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <span>{f.nome}</span>
                  <span className="font-medium tabular-nums">{formatarMoeda(Number(f.valor))}</span>
                </li>
              ))}
            </ul>
          </Cartao>
        ) : (
          <EstadoVazio titulo="Nada recebido hoje ainda." />
        )}
      </Secao>

      <Secao
        titulo="Últimas vendas"
        acao={
          <Link href="/gestor/vendas" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            Ver todas
          </Link>
        }
      >
        {d.ultimas.length ? (
          <Cartao className="p-0">
            <ul className="divide-y">
              {d.ultimas.map((v) => (
                <LinhaVenda key={v.id} venda={v} />
              ))}
            </ul>
          </Cartao>
        ) : (
          <EstadoVazio titulo="Nenhuma venda hoje ainda." descricao="Quando o caixa vender, ela aparece aqui." />
        )}
      </Secao>
    </div>
  );
}
