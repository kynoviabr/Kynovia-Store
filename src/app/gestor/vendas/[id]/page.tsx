import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Ban, ShieldCheck } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import type { GestorVenda } from "@/lib/gestor";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Cartao, Secao } from "../../componentes";

export const metadata = { title: "Venda" };

// Detalhe da venda (M13). Só leitura: sem botões de ação. Do cliente, só o primeiro nome.
export default function PaginaVenda({ params }: PageProps<"/gestor/vendas/[id]">) {
  return (
    <div className="space-y-4">
      <Link href="/gestor/vendas" className="inline-flex items-center gap-1 text-sm font-medium text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        Vendas
      </Link>
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ params }: { params: PageProps<"/gestor/vendas/[id]">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <EstadoVazio titulo="Venda não encontrada." />;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("gestor_venda", { p_id: id });
  if (error) return <EstadoErro titulo="Não foi possível carregar a venda." />;
  if (!data) return <EstadoVazio titulo="Venda não encontrada." descricao="Ela pode ser de outra loja." />;
  const v = data as unknown as GestorVenda;
  const cancelada = v.estado === "cancelada";

  const linhas: [string, string | null][] = [
    ["Vendedor", v.vendedor],
    ["Registrada por", v.registrada_por],
    ["Cliente", v.cliente],
  ];

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-xl">
          Venda nº {v.numero}
          {cancelada && <Badge variant="outline" className="border-destructive/40 text-destructive">Cancelada</Badge>}
        </h1>
        <p className="text-sm text-muted-foreground">{formatarDataHora(v.criada_em)}</p>
        <p className={`font-heading text-3xl font-medium tabular-nums ${cancelada ? "text-muted-foreground line-through" : ""}`}>{formatarMoeda(Number(v.total))}</p>
      </header>

      {cancelada && (
        <div role="status" className="flex gap-2 rounded-xl border border-destructive/30 bg-danger-bg p-3 text-sm">
          <Ban className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <p>
            Cancelada{v.cancelada_por ? ` por ${v.cancelada_por}` : ""}
            {v.cancelada_em ? ` em ${formatarDataHora(v.cancelada_em)}` : ""}
            {v.motivo_cancelamento ? `. Motivo: ${v.motivo_cancelamento}` : ""}.
          </p>
        </div>
      )}
      {v.desconto_liberado_por && (
        <div role="status" className="flex gap-2 rounded-xl border border-warning/30 bg-warning-bg p-3 text-sm text-warning">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>Desconto acima do limite liberado por {v.desconto_liberado_por}.</p>
        </div>
      )}

      <Secao titulo="Itens">
        <Cartao className="p-0">
          <ul className="divide-y">
            {v.itens.map((i, n) => (
              <li key={n} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{i.descricao}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {Number(i.quantidade)} × {formatarMoeda(Number(i.preco))}
                    {Number(i.desconto) > 0 ? ` · desconto ${formatarMoeda(Number(i.desconto))}` : ""}
                  </p>
                </div>
                <span className="font-medium tabular-nums">{formatarMoeda(Number(i.total))}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1 border-t px-4 py-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="tabular-nums">{formatarMoeda(Number(v.subtotal))}</dd>
            </div>
            {Number(v.desconto) > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Descontos</dt>
                <dd className="tabular-nums">−{formatarMoeda(Number(v.desconto))}</dd>
              </div>
            )}
            <div className="flex justify-between font-medium">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatarMoeda(Number(v.total))}</dd>
            </div>
          </dl>
        </Cartao>
      </Secao>

      <Secao titulo="Pagamento">
        <Cartao className="p-0">
          <ul className="divide-y">
            {v.pagamentos.map((p, n) => (
              <li key={n} className="flex justify-between px-4 py-2.5 text-sm">
                <span>
                  {p.nome}
                  {p.parcelas && p.parcelas > 1 ? ` em ${p.parcelas}x` : ""}
                </span>
                <span className="tabular-nums">{formatarMoeda(Number(p.valor))}</span>
              </li>
            ))}
            {Number(v.troco) > 0 && (
              <li className="flex justify-between px-4 py-2.5 text-sm text-muted-foreground">
                <span>Troco</span>
                <span className="tabular-nums">{formatarMoeda(Number(v.troco))}</span>
              </li>
            )}
          </ul>
        </Cartao>
      </Secao>

      <Cartao>
        <dl className="space-y-1.5 text-sm">
          {linhas.map(([rotulo, valor]) => (
            <div key={rotulo} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{rotulo}</dt>
              <dd>{valor ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </Cartao>
    </div>
  );
}
