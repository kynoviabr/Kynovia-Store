import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, Gift, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarNomesEquipe } from "../../estoque/dados";
import { carregarNomesVendedores } from "../../pdv/dados";
import { carregarLojaRecibo } from "../../pdv/dados";
import { TrocarVendedor } from "../../comissoes/componentes";
import { CancelarVenda, Reimprimir } from "./acoes";
import { AcoesRecibo } from "@/components/acoes-recibo";
import { obterLinkComQr } from "@/lib/recibos-servidor";
import { mascararTelefone, type LinkRecibo } from "@/lib/recibos";

export default function PaginaVenda({ params }: PageProps<"/vendas/[id]">) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

const ESTADOS_ENVIO: Record<string, string> = {
  enviando: "Enviando",
  enviado: "Enviado",
  atrasado: "Atrasado",
  entregue: "Entregue",
  nao_enviado: "Não enviado",
  devolvido: "Voltou",
  spam: "Marcado como spam",
};
const SITUACOES_WHATSAPP: Record<string, string> = { pedido: "Enviando", enviado: "Enviado", entregue: "Entregue", lido: "Lido", falhou: "Não enviado" };
const NOMES_TIPO_ENVIO: Record<string, string> = { recibo: "Venda", venda: "Venda", troca: "Troca", devolucao: "Devolução" };

const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const diaDe = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));

async function Conteudo({ params }: { params: PageProps<"/vendas/[id]">["params"] }) {
  const sessao = await exigirLoja();
  const gestao = sessao.papel !== "caixa";
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <EstadoVazio titulo="Venda não encontrada" />;
  const supabase = await criarClienteServidor();
  const [{ data: v, error }, nomes, vendedores, { loja }, { data: formas }] = await Promise.all([
    supabase
      .from("vendas")
      .select(
        "*, clientes(nome, telefone, email), devolucoes(id, registrada_em, valor_total, valor_fiado, valor_credito, valor_reembolsado, registrada_por, devolucoes_itens(quantidade, estado, valor, venda_item_id)), vendas_itens(id, descricao, codigo, quantidade, preco_unitario, desconto, total, presente, kit, vendas_itens_custo(custo_unitario)), vendas_pagamentos(forma_id, tipo, valor, parcelas), fiados(vencimento, valor, recebido, estado)",
      )
      .eq("id", id)
      .maybeSingle(),
    carregarNomesEquipe(),
    carregarNomesVendedores(),
    carregarLojaRecibo(),
    supabase.from("formas_pagamento").select("id, nome"),
  ]);
  const { data: ativos } = gestao ? await supabase.from("vendedores").select("id, nome").eq("ativo", true).order("nome") : { data: [] };
  if (error) return <EstadoErro titulo="Não foi possível carregar a venda." />;
  if (!v) return <EstadoVazio titulo="Venda não encontrada" descricao="Ela pode ser de um caixa já fechado." />;

  // Recibo digital (M5): links da venda, do recibo de troca e de cada devolução, e o histórico de envios.
  const concluida = v.estado === "concluida";
  const temPresente = v.vendas_itens.some((i) => i.presente);
  const [linkVenda, linkTroca, linksDevolucao, { data: envios }, { data: whats }] = await Promise.all([
    concluida ? obterLinkComQr(supabase, { tipo: "venda", venda: v.id }) : null,
    concluida && temPresente ? obterLinkComQr(supabase, { tipo: "troca", venda: v.id }) : null,
    Promise.all(v.devolucoes.map((d) => obterLinkComQr(supabase, { tipo: "devolucao", venda: v.id, devolucao: d.id }))),
    gestao
      ? supabase.from("envios_email").select("id, tipo, destinatario, estado, erro, automatico, pedido_por, criado_em").eq("venda_id", v.id).order("criado_em", { ascending: false })
      : { data: [] },
    gestao ? supabase.from("envios_whatsapp").select("id, tipo, quem, quando, origem, situacao, erro, clientes(telefone)").eq("venda_id", v.id).order("quando", { ascending: false }) : { data: [] },
  ]);
  const linkDevolucao: Record<string, LinkRecibo | null> = Object.fromEntries(v.devolucoes.map((d, n) => [d.id, linksDevolucao[n]]));
  const clienteRecibo = v.clientes ? { nome: v.clientes.nome, telefone: v.clientes.telefone, email: v.clientes.email } : null;
  const historico = [
    ...(envios ?? []).map((e) => ({
      chave: `e${e.id}`,
      quando: e.criado_em,
      canal: e.automatico ? "E-mail automático" : "E-mail",
      tipo: e.tipo,
      para: e.destinatario,
      estado: ESTADOS_ENVIO[e.estado] ?? e.estado,
      erro: e.erro,
      quem: e.pedido_por ? (nomes[e.pedido_por] ?? "") : "",
    })),
    ...(whats ?? []).map((w) => ({
      chave: `w${w.id}`,
      quando: w.quando,
      // Manual (M5): o sistema só sabe que a conversa foi aberta. Automático pela Aura (M19): a situação vem da Aura.
      canal: w.origem === "aura" ? "WhatsApp automático" : "WhatsApp",
      tipo: w.tipo,
      para: w.origem === "aura" && w.clientes?.telefone ? mascararTelefone(w.clientes.telefone) : "—",
      estado: w.origem === "aura" ? (SITUACOES_WHATSAPP[w.situacao ?? ""] ?? "—") : "Conversa aberta",
      erro: w.erro as string | null,
      quem: w.quem ? (nomes[w.quem] ?? "") : "",
    })),
  ].sort((a, b) => b.quando.localeCompare(a.quando));

  const numero = String(v.numero).padStart(6, "0");
  const nomeForma = Object.fromEntries((formas ?? []).map((f) => [f.id, f.nome]));
  const custo = v.vendas_itens.reduce<number | null>((s, i) => {
    const c = i.vendas_itens_custo?.custo_unitario;
    return s === null || c === null || c === undefined ? null : s + Number(c) * i.quantidade;
  }, 0);
  const margem = gestao && custo !== null ? Number(v.total) - custo : null;
  const recibo = {
    loja,
    numero: v.numero,
    data: v.criada_em,
    itens: v.vendas_itens.map((i) => ({ ...i, preco_unitario: Number(i.preco_unitario), desconto: Number(i.desconto), total: Number(i.total) })),
    subtotal: Number(v.subtotal),
    desconto: Number(v.desconto_itens) + Number(v.desconto_venda),
    total: Number(v.total),
    pagamentos: v.vendas_pagamentos.map((p) => ({ nome: nomeForma[p.forma_id] ?? p.tipo, valor: Number(p.valor), parcelas: p.parcelas })),
    troco: Number(v.troco),
    cliente: v.clientes?.nome,
    vendedor: v.vendedor_id ? vendedores[v.vendedor_id] : null,
  };

  return (
    <>
      <header className="space-y-2">
        <Link href="/vendas" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          Vendas
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl">
              Venda {numero}
              {v.estado === "cancelada" && (
                <Badge variant="outline" className="text-muted-foreground">
                  Cancelada
                </Badge>
              )}
            </h1>
            <p className="text-sm text-muted-foreground">
              {[
                formatarDataHora(v.criada_em),
                v.vendedor_id ? `Vendedor ${vendedores[v.vendedor_id] ?? ""}` : null,
                v.registrada_por && v.registrada_por !== v.vendedor_usuario_id ? `Registrada por ${nomes[v.registrada_por] ?? ""}` : null,
                v.clientes ? `Cliente ${v.clientes.nome}` : null,
                v.cpf_nota ? `CPF na nota ${v.cpf_nota}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {v.estado === "concluida" && <Reimprimir recibo={{ ...recibo, qr: linkVenda?.qr }} qrTroca={linkTroca?.qr} />}
            {v.estado === "concluida" && (
              <Button asChild variant="outline">
                <Link href={`/pdv/troca?venda=${v.id}`}>
                  <RefreshCcw aria-hidden />
                  Devolver itens
                </Link>
              </Button>
            )}
            {gestao && v.estado === "concluida" && <TrocarVendedor venda={v.id} atual={v.vendedor_id} vendedores={ativos ?? []} />}
            {gestao && v.estado === "concluida" && !v.devolucoes.length && diaDe(v.criada_em) === hoje() && <CancelarVenda id={v.id} numero={numero} />}
          </div>
        </div>
      </header>
      {v.estado === "cancelada" && (
        <p className="rounded-md bg-subtle px-3 py-2 text-sm">
          Cancelada por {v.cancelada_por ? (nomes[v.cancelada_por] ?? "") : ""} em {formatarDataHora(v.cancelada_em)}: {v.motivo_cancelamento}
        </p>
      )}
      <Card className="shadow-card">
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead className="text-right">Qtd.</TableHead>
                <TableHead className="text-right">Preço</TableHead>
                <TableHead className="text-right">Desconto</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {v.vendas_itens.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>
                    <p className="font-medium">
                      {i.descricao}
                      {i.kit && (
                        <Badge variant="outline" className="ml-2">
                          Kit
                        </Badge>
                      )}
                      {i.presente && <Gift className="ml-2 inline size-4 text-primary" aria-label="Presente" />}
                    </p>
                    <p className="text-xs text-muted-foreground">{i.codigo}</p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{i.quantidade}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarMoeda(Number(i.preco_unitario))}</TableCell>
                  <TableCell className="text-right tabular-nums">{Number(i.desconto) ? formatarMoeda(Number(i.desconto)) : "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarMoeda(Number(i.total))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      {v.devolucoes.length > 0 && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Devoluções</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {v.devolucoes.map((d) => (
              <div key={d.id} className="rounded-md border px-3 py-2">
                <p className="font-medium">
                  {formatarDataHora(d.registrada_em)} · {formatarMoeda(Number(d.valor_total))}
                  {d.registrada_por && <span className="font-normal text-muted-foreground"> · {nomes[d.registrada_por] ?? ""}</span>}
                </p>
                <ul className="mt-1 text-muted-foreground">
                  {d.devolucoes_itens.map((di, n) => (
                    <li key={n}>
                      {di.quantidade} × {v.vendas_itens.find((i) => i.id === di.venda_item_id)?.descricao ?? ""} ·{" "}
                      {di.estado === "lacrado" ? "lacrado, voltou ao estoque" : "com defeito, virou perda"}
                    </li>
                  ))}
                </ul>
                <p className="mt-1">
                  {[
                    Number(d.valor_fiado) ? `Abatido do fiado ${formatarMoeda(Number(d.valor_fiado))}` : null,
                    Number(d.valor_credito) ? `Crédito ${formatarMoeda(Number(d.valor_credito))}` : null,
                    Number(d.valor_reembolsado) ? `Devolvido ${formatarMoeda(Number(d.valor_reembolsado))}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {linkDevolucao[d.id] && (
                  <div className="mt-2">
                    <AcoesRecibo
                      alvo={{ tipo: "devolucao", venda: v.id, devolucao: d.id }}
                      link={linkDevolucao[d.id]!.link}
                      loja={loja.nome}
                      cliente={clienteRecibo}
                    />
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      {(linkVenda || historico.length > 0) && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Recibo</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {linkVenda && (
              <AcoesRecibo alvo={{ tipo: "venda", venda: v.id }} link={linkVenda.link} loja={loja.nome} cliente={clienteRecibo} />
            )}
            {linkTroca && (
              <div className="space-y-2 border-t pt-4">
                <p className="text-sm font-medium">Recibo de troca (presente, sem valores)</p>
                <AcoesRecibo alvo={{ tipo: "troca", venda: v.id }} link={linkTroca.link} loja={loja.nome} />
              </div>
            )}
            {gestao && historico.length > 0 && (
              <div className="space-y-2 border-t pt-4">
                <p className="text-sm font-medium">Envios</p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Quando</TableHead>
                      <TableHead>Canal</TableHead>
                      <TableHead>Recibo</TableHead>
                      <TableHead>Para</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Quem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historico.map((h) => (
                      <TableRow key={h.chave}>
                        <TableCell className="tabular-nums">{formatarDataHora(h.quando)}</TableCell>
                        <TableCell>{h.canal}</TableCell>
                        <TableCell>{NOMES_TIPO_ENVIO[h.tipo] ?? h.tipo}</TableCell>
                        <TableCell className="whitespace-normal break-all">{h.para}</TableCell>
                        <TableCell className="whitespace-normal">
                          {h.estado}
                          {h.erro && <span className="block text-xs text-muted-foreground">{h.erro}</span>}
                        </TableCell>
                        <TableCell>{h.quem || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Pagamento</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-1 text-sm">
              {v.vendas_pagamentos.map((p, n) => (
                <div key={n} className="flex justify-between">
                  <dt>
                    {nomeForma[p.forma_id] ?? p.tipo}
                    {p.parcelas > 1 && ` em ${p.parcelas}x`}
                  </dt>
                  <dd className="tabular-nums">{formatarMoeda(Number(p.valor))}</dd>
                </div>
              ))}
              {Number(v.troco) > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <dt>Troco</dt>
                  <dd className="tabular-nums">{formatarMoeda(Number(v.troco))}</dd>
                </div>
              )}
              {v.fiados.map((f, n) => (
                <p key={n} className="pt-1 text-xs text-muted-foreground">
                  Fiado com vencimento em {f.vencimento.split("-").reverse().join("/")}: recebido {formatarMoeda(Number(f.recebido))} de{" "}
                  {formatarMoeda(Number(f.valor))}
                </p>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Totais</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="tabular-nums">{formatarMoeda(Number(v.subtotal))}</dd>
              </div>
              {Number(v.desconto_itens) + Number(v.desconto_venda) > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">
                    Desconto
                    {v.desconto_liberado_por && v.desconto_liberado_por !== v.registrada_por && ` (liberado por ${nomes[v.desconto_liberado_por] ?? ""})`}
                  </dt>
                  <dd className="tabular-nums">− {formatarMoeda(Number(v.desconto_itens) + Number(v.desconto_venda))}</dd>
                </div>
              )}
              <div className="flex justify-between font-medium">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatarMoeda(Number(v.total))}</dd>
              </div>
              {gestao && (
                <div className="flex justify-between pt-1 text-muted-foreground">
                  <dt>Margem sobre o custo</dt>
                  <dd className="tabular-nums">{margem === null ? "sem custo em algum item" : formatarMoeda(margem)}</dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
