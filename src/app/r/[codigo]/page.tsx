import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, FileQuestion } from "lucide-react";
import { EstadoCarregando, EstadoErro } from "@/components/estados";
import { Card, CardContent } from "@/components/ui/card";
import { formatarData, formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { formatarDocumento, formatarTelefone, numeroVenda, TITULO_RECIBO, type ReciboPublico } from "@/lib/recibos";
import { criarClienteServidor } from "@/lib/supabase/server";
import { BotoesRecibo } from "./botoes";

// Recibo digital (M5), aberto pelo link do WhatsApp, do e-mail ou do QR Code, sem login.
// Na tela é uma coluna estreita; na impressão e no PDF sai em folha A4, sem os botões.
// O estilo abaixo troca a bobina de 80 mm do balcão (globals.css) pela folha A4 só nesta página.
const IMPRESSAO_A4 = `@media print {
  @page { size: A4; margin: 15mm; }
  body * { visibility: visible; }
  .nao-imprimir { display: none !important; }
}`;

export default function PaginaRecibo({ params }: PageProps<"/r/[codigo]">) {
  return (
    <div className="w-full max-w-lg print:max-w-none">
      <style>{IMPRESSAO_A4}</style>
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

function NaoEncontrado() {
  return (
    <Card className="shadow-card">
      <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
        <FileQuestion className="size-6 text-muted-foreground" aria-hidden />
        <h1 className="font-heading text-lg font-semibold">Recibo não encontrado</h1>
        <p className="text-sm text-muted-foreground">O link pode ter vencido ou estar incompleto. Peça um novo à loja.</p>
      </CardContent>
    </Card>
  );
}

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className={forte ? "flex justify-between gap-4 font-semibold" : "flex justify-between gap-4"}>
      <dt>{rotulo}</dt>
      <dd className="tabular-nums">{valor}</dd>
    </div>
  );
}

async function Conteudo({ params }: { params: PageProps<"/r/[codigo]">["params"] }) {
  const { codigo } = await params;
  if (!/^[0-9a-f]{32}$/.test(codigo)) return <NaoEncontrado />;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("recibo_publico", { p_codigo: codigo });
  if (error) return <EstadoErro titulo="Não foi possível abrir o recibo." />;
  if (!data) return <NaoEncontrado />;
  const r = data as unknown as ReciboPublico;
  const documento = formatarDocumento(r.loja.tipo_documento, r.loja.documento);
  const telefone = formatarTelefone(r.loja.telefone);

  return (
    <div className="space-y-4">
      <Card className="shadow-card print:border-0 print:shadow-none">
        <CardContent className="space-y-5 py-2 text-sm">
          <header className="space-y-1 text-center">
            <p className="font-heading text-xl font-semibold">{r.loja.nome}</p>
            {documento && <p className="text-muted-foreground">{documento}</p>}
            {r.loja.endereco && <p className="text-muted-foreground">{r.loja.endereco}</p>}
            {(telefone || r.loja.email) && <p className="text-muted-foreground">{[telefone, r.loja.email].filter(Boolean).join(" · ")}</p>}
          </header>

          <div className="space-y-1 border-y py-3 text-center">
            <h1 className="font-heading text-base font-semibold">{TITULO_RECIBO[r.tipo]}</h1>
            <p className="text-xs text-muted-foreground">Não é documento fiscal</p>
          </div>

          {r.estado === "cancelada" && (
            <p className="flex items-center gap-2 rounded-xl border border-warning/20 bg-warning-bg px-4 py-3 font-medium text-warning">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              Venda cancelada em {formatarData(r.cancelada_em)}
            </p>
          )}

          <dl className="space-y-1">
            <Linha rotulo="Venda" valor={numeroVenda(r.numero)} />
            <Linha rotulo="Data" valor={formatarDataHora(r.criada_em)} />
            {r.cliente && <Linha rotulo="Cliente" valor={r.cliente} />}
            {r.vendedor && r.tipo !== "devolucao" && <Linha rotulo="Vendedor" valor={r.vendedor} />}
            {r.tipo === "devolucao" && r.devolucao && <Linha rotulo="Devolução" valor={formatarDataHora(r.devolucao.registrada_em)} />}
          </dl>

          {r.tipo === "devolucao" && r.devolucao ? (
            <>
              <ul className="space-y-2 border-t pt-3">
                {r.devolucao.itens.map((i, n) => (
                  <li key={n} className="flex justify-between gap-4">
                    <span>
                      {i.quantidade} × {i.descricao}
                      <span className="block text-xs text-muted-foreground">{i.estado === "lacrado" ? "Lacrado" : "Com defeito"}</span>
                    </span>
                    <span className="tabular-nums">{formatarMoeda(Number(i.valor))}</span>
                  </li>
                ))}
              </ul>
              <dl className="space-y-1 border-t pt-3">
                <Linha rotulo="Total devolvido" valor={formatarMoeda(Number(r.devolucao.valor_total))} forte />
                {Number(r.devolucao.valor_fiado) > 0 && <Linha rotulo="Abatido do fiado" valor={formatarMoeda(Number(r.devolucao.valor_fiado))} />}
                {Number(r.devolucao.valor_credito) > 0 && <Linha rotulo="Crédito na loja" valor={formatarMoeda(Number(r.devolucao.valor_credito))} />}
                {Number(r.devolucao.valor_reembolsado) > 0 && (
                  <Linha
                    rotulo={`Devolvido em ${r.devolucao.forma_reembolso ?? "dinheiro"}`}
                    valor={formatarMoeda(Number(r.devolucao.valor_reembolsado))}
                  />
                )}
              </dl>
            </>
          ) : r.tipo === "troca" ? (
            <ul className="space-y-2 border-t pt-3">
              {(r.itens ?? []).map((i, n) => (
                <li key={n} className="flex justify-between gap-4">
                  <span>{i.descricao}</span>
                  <span className="tabular-nums">Qtd. {i.quantidade}</span>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <ul className="space-y-2 border-t pt-3">
                {(r.itens ?? []).map((i, n) => (
                  <li key={n} className="flex justify-between gap-4">
                    <span>
                      {i.descricao}
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {i.quantidade} × {formatarMoeda(Number(i.preco_unitario))}
                        {Number(i.desconto) > 0 && ` − desconto ${formatarMoeda(Number(i.desconto))}`}
                      </span>
                    </span>
                    <span className="tabular-nums">{formatarMoeda(Number(i.total))}</span>
                  </li>
                ))}
              </ul>
              <dl className="space-y-1 border-t pt-3">
                <Linha rotulo="Subtotal" valor={formatarMoeda(Number(r.subtotal))} />
                {Number(r.desconto) > 0 && <Linha rotulo="Desconto" valor={`− ${formatarMoeda(Number(r.desconto))}`} />}
                <Linha rotulo="Total" valor={formatarMoeda(Number(r.total))} forte />
                {(r.pagamentos ?? []).map((p, n) => (
                  <Linha key={n} rotulo={`${p.nome}${p.parcelas > 1 ? ` em ${p.parcelas}x` : ""}`} valor={formatarMoeda(Number(p.valor))} />
                ))}
                {Number(r.troco) > 0 && <Linha rotulo="Troco" valor={formatarMoeda(Number(r.troco))} />}
              </dl>
              {(r.devolucoes ?? []).length > 0 && (
                <div className="space-y-1 border-t pt-3">
                  <p className="font-medium">Devoluções</p>
                  {r.devolucoes!.map((d, n) => (
                    <p key={n} className="text-muted-foreground">
                      {formatarData(d.registrada_em)}: {d.itens.map((i) => `${i.quantidade} × ${i.descricao}`).join(", ")} (
                      {formatarMoeda(Number(d.valor_total))})
                    </p>
                  ))}
                </div>
              )}
            </>
          )}

          {r.tipo !== "devolucao" && r.estado === "concluida" && r.loja.prazo_troca > 0 && (
            <p className="border-t pt-3 text-center text-muted-foreground">
              Trocas em até {r.loja.prazo_troca} dias a partir da compra, com este recibo.
            </p>
          )}
        </CardContent>
      </Card>

      <BotoesRecibo />

      {r.pode_sair && (
        <p className="nao-imprimir text-center text-xs text-muted-foreground">
          <Link href={`/r/${codigo}/sair`} className="underline underline-offset-2 hover:text-foreground">
            Não quero mais receber e-mails da {r.loja.nome}
          </Link>
        </p>
      )}
    </div>
  );
}
