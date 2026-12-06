import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dataCurta } from "@/lib/fiado";
import { formatarData, formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarNomesEquipe } from "../../estoque/dados";
import { carregarResumoCaixa, carregarFormas } from "../../pdv/dados";
import { AjustarCredito, FormularioCliente, ReceberFiado } from "../componentes";

export default function PaginaCliente({ params }: PageProps<"/clientes/[id]">) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

async function Conteudo({ params }: { params: PageProps<"/clientes/[id]">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <EstadoVazio titulo="Cliente não encontrado" />;
  const supabase = await criarClienteServidor();
  const sessao = await exigirLoja();
  const [{ data: c, error }, { data: fiados }, formas, { resumo }, { data: creditos }, { data: historico }, nomes] = await Promise.all([
    supabase.from("clientes").select("id, nome, telefone, email, cpf, aceita_email, aceita_whatsapp, whatsapp_recusado_em, criado_em").eq("id", id).maybeSingle(),
    supabase
      .from("fiados")
      .select("id, valor, recebido, vencimento, estado, criado_em, venda_id, perdoado_em, motivo_perdao, valor_perdoado")
      .eq("cliente_id", id)
      .order("criado_em", { ascending: false }),
    carregarFormas(),
    carregarResumoCaixa(),
    supabase.from("creditos_clientes").select("id, valor, origem, observacao, quando").eq("cliente_id", id).order("quando", { ascending: false }).limit(50),
    supabase.rpc("historico_fiados_cliente", { p_cliente: id }),
    carregarNomesEquipe(),
  ]);
  // O número da venda vem da lista de fiados (função do banco): o caixa não lê vendas de caixas fechados.
  const { data: lista } = await supabase.rpc("lista_fiados");
  const numeros = await numerosDasVendas(supabase, (fiados ?? []).map((f) => f.venda_id), lista as unknown as { venda_id: string; numero: number }[] | null);
  const hist = (historico ?? { vencimentos: [], cobrancas: [] }) as unknown as Historico;
  const saldoCredito = (creditos ?? []).reduce((s, x) => s + Number(x.valor), 0);
  if (error) return <EstadoErro titulo="Não foi possível carregar o cliente." />;
  if (!c) return <EstadoVazio titulo="Cliente não encontrado" />;
  const emAberto = (fiados ?? []).filter((f) => f.estado === "aberto").reduce((s, f) => s + Number(f.valor) - Number(f.recebido), 0);
  const formasRecebimento = formas.filter((f) => !["fiado", "credito_loja"].includes(f.tipo));

  return (
    <>
      <header className="space-y-2">
        <Link href="/clientes" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          Clientes
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl">{c.nome}</h1>
            <p className="text-sm text-muted-foreground">
              {[
                c.telefone?.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3"),
                c.email,
                c.cpf ? `CPF ${c.cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4")}` : null,
                `Cliente desde ${formatarData(c.criado_em)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {c.telefone && (
              <p className="text-sm text-muted-foreground">
                {c.aceita_whatsapp
                  ? "Aceita receber recibo e avisos pelo WhatsApp."
                  : c.whatsapp_recusado_em
                    ? `Pediu para não receber mensagens pelo WhatsApp em ${formatarData(c.whatsapp_recusado_em)}.`
                    : "Não aceitou receber mensagens pelo WhatsApp."}
              </p>
            )}
          </div>
          <FormularioCliente
            key={JSON.stringify(c)}
            cliente={{ id: c.id, nome: c.nome, telefone: c.telefone ?? "", email: c.email ?? "", cpf: c.cpf ?? "", aceita_email: c.aceita_email, aceita_whatsapp: c.aceita_whatsapp }}
          />
        </div>
      </header>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">Fiado · em aberto {formatarMoeda(emAberto)}</CardTitle>
        </CardHeader>
        <CardContent>
          {!resumo && emAberto > 0 && <p className="mb-3 text-sm text-muted-foreground">Abra o caixa para receber.</p>}
          {!fiados?.length ? (
            <p className="text-sm text-muted-foreground">Nenhuma compra fiado.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Venda</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right">Recebido</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fiados.map((f) => {
                  const vencido = f.estado === "aberto" && f.vencimento < hoje();
                  return (
                    <TableRow key={f.id}>
                      <TableCell>
                        <Link href={`/vendas/${f.venda_id}`} className="font-mono hover:underline">
                          {numeros[f.venda_id] ? String(numeros[f.venda_id]).padStart(6, "0") : "Ver venda"}
                        </Link>
                      </TableCell>
                      <TableCell>{formatarDataHora(f.criado_em)}</TableCell>
                      <TableCell>
                        {f.vencimento.split("-").reverse().join("/")}
                        {vencido && (
                          <Badge variant="outline" className="ml-2 border-warning/40 bg-warning-bg text-warning">
                            Vencido
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatarMoeda(Number(f.valor))}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatarMoeda(Number(f.recebido))}</TableCell>
                      <TableCell className="text-right">
                        {f.estado === "aberto" ? (
                          resumo && <ReceberFiado fiado={f.id} aberto={Number(f.valor) - Number(f.recebido)} formas={formasRecebimento} />
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            {{ recebido: "Recebido", cancelado: "Cancelado", perdoado: "Baixa dada" }[f.estado] ?? f.estado}
                            {f.estado === "perdoado" && f.motivo_perdao && (
                              <span className="block text-xs">
                                {formatarData(f.perdoado_em)}: {f.motivo_perdao}
                              </span>
                            )}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {(hist.vencimentos.length > 0 || hist.cobrancas.length > 0) && (
            <div className="mt-4 space-y-1 border-t pt-3">
              <p className="text-sm font-medium">Histórico do fiado</p>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {[
                  ...hist.vencimentos.map((v) => ({
                    quando: v.quando,
                    texto: `Vencimento mudou de ${dataCurta(v.antigo)} para ${dataCurta(v.novo)}: ${v.motivo}`,
                    quem: v.quem,
                  })),
                  ...hist.cobrancas.map((x) => ({
                    quando: x.quando,
                    texto: `Cobrado pelo WhatsApp (${x.fiados.length} ${x.fiados.length === 1 ? "fiado" : "fiados"})`,
                    quem: x.quem,
                  })),
                ]
                  .sort((a, b) => b.quando.localeCompare(a.quando))
                  .slice(0, 20)
                  .map((h, i) => (
                    <li key={i}>
                      <span className="tabular-nums">{formatarDataHora(h.quando)}</span> · {h.texto}
                      {h.quem && nomes[h.quem] ? ` · ${nomes[h.quem]}` : ""}
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
      <Card className="shadow-card">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <CardTitle className="font-heading text-base">Crédito na loja · saldo {formatarMoeda(saldoCredito)}</CardTitle>
          {sessao.papel === "dono" && <AjustarCredito cliente={c.id} />}
        </CardHeader>
        <CardContent>
          {!creditos?.length ? (
            <p className="text-sm text-muted-foreground">Sem crédito. Ele nasce de uma troca ou devolução.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quando</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {creditos.map((x) => (
                  <TableRow key={x.id}>
                    <TableCell>{formatarDataHora(x.quando)}</TableCell>
                    <TableCell className="whitespace-normal">
                      {{ devolucao: "Devolução", venda: "Usado numa venda", cancelamento: "Venda cancelada", ajuste: "Ajuste" }[x.origem] ?? x.origem}
                      {x.observacao && <p className="text-xs text-muted-foreground">{x.observacao}</p>}
                    </TableCell>
                    <TableCell className={Number(x.valor) < 0 ? "text-right text-destructive tabular-nums" : "text-right text-success tabular-nums"}>
                      {Number(x.valor) > 0 ? "+" : ""}
                      {formatarMoeda(Number(x.valor))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}

type Historico = {
  vencimentos: { fiado_id: string; antigo: string; novo: string; motivo: string; quem: string | null; quando: string }[];
  cobrancas: { fiados: string[]; quem: string | null; quando: string }[];
};

// Número de cada venda: da lista de fiados em aberto e, para os já fechados, da própria venda (quando o RLS deixa ler).
async function numerosDasVendas(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  ids: string[],
  lista: { venda_id: string; numero: number }[] | null,
) {
  const mapa: Record<string, number> = Object.fromEntries((lista ?? []).map((l) => [l.venda_id, l.numero]));
  const faltam = [...new Set(ids.filter((v) => !mapa[v]))];
  if (faltam.length) {
    const { data } = await supabase.from("vendas").select("id, numero").in("id", faltam);
    for (const v of data ?? []) mapa[v.id] = v.numero;
  }
  return mapa;
}
