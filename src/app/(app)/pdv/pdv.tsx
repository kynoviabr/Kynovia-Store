"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, Gift, Loader2, Minus, Plus, Printer, Store, Trash2, UserRound, WifiOff, X } from "lucide-react";
import { Campo, MensagemFormulario } from "@/components/formulario";
import { Recibo, type DadosRecibo } from "@/components/recibo";
import { SeletorBusca } from "@/components/seletor-busca";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatarMoeda } from "@/lib/formatos";
import {
  centavos,
  lerDesconto,
  lerValor,
  valorParaCampo,
  type ClienteBusca,
  type FormaPagamento,
  type ItemBusca,
  type Membro,
} from "@/lib/pdv";
import { AcoesRecibo } from "@/components/acoes-recibo";
import type { VendaEsperando } from "@/lib/vitrine";
import { descartarCarrinho, type CarrinhoPdv } from "../vitrine/actions";
import { buscarClientes, buscarItensVenda, finalizarVenda, salvarCliente, type LinksVenda, type ResultadoVenda } from "./actions";
import { VendasEsperando } from "./vendas-esperando";

type Item = ItemBusca & { quantidade: number; desconto: string; presente: boolean };
type Pagamento = { valor: string; parcelas: string; vencimento: string };

// Conexão: o PDV não vende sem internet (o design do sistema não prevê operação offline).
function useOnline() {
  return useSyncExternalStore(
    (aviso) => {
      window.addEventListener("online", aviso);
      window.addEventListener("offline", aviso);
      return () => {
        window.removeEventListener("online", aviso);
        window.removeEventListener("offline", aviso);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

const hojeMais = (dias: number) => {
  const d = new Date(Date.now() + dias * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
};

export function Pdv({
  usuarioId,
  papel,
  limiteDesconto,
  formas,
  membros,
  loja,
  clienteInicial,
  carrinhoInicial,
  esperando = [],
}: {
  usuarioId: string;
  papel: string;
  limiteDesconto: number;
  formas: FormaPagamento[];
  membros: Membro[];
  loja: DadosRecibo["loja"];
  // Vindo da troca (M9): o cliente já chega escolhido, com o crédito.
  clienteInicial?: ClienteBusca | null;
  // Vindo da Vitrine: itens e vendedor do carrinho.
  carrinhoInicial?: CarrinhoPdv | null;
  esperando?: VendaEsperando[];
}) {
  const [idVenda, setIdVenda] = useState(() => crypto.randomUUID());
  const [itens, setItens] = useState<Item[]>(() => (carrinhoInicial?.itens ?? []).map((i) => ({ ...i, desconto: "", presente: false })));
  const [carrinhoId, setCarrinhoId] = useState<string | null>(carrinhoInicial?.id ?? null);
  const [cliente, setCliente] = useState<ClienteBusca | null>(clienteInicial ?? null);
  // Vendedor padrão: o ligado a quem está no caixa.
  const vendedorPadrao = membros.find((m) => m.usuario_id === usuarioId)?.id ?? membros[0]?.id ?? "";
  const vendedorDoCarrinho = (c?: CarrinhoPdv | null) => (c?.vendedor_id && membros.some((m) => m.id === c.vendedor_id) ? c.vendedor_id : null);
  const [vendedor, setVendedor] = useState(vendedorDoCarrinho(carrinhoInicial) ?? vendedorPadrao);
  const [descontoVenda, setDescontoVenda] = useState("");
  const [cpfNota, setCpfNota] = useState("");
  const [receberAberto, setReceberAberto] = useState(false);
  const [clienteAberto, setClienteAberto] = useState(false);
  const [concluida, setConcluida] = useState<Concluida | null>(null);
  const busca = useRef<HTMLInputElement>(null);
  const campoDesconto = useRef<HTMLInputElement>(null);
  const online = useOnline();

  // Contas da tela. O banco refaz tudo ao gravar.
  const contas = useMemo(() => {
    const subtotal = centavos(itens.reduce((s, i) => s + i.quantidade * i.preco, 0));
    const descontosItens = itens.map((i) => lerDesconto(i.desconto, i.quantidade * i.preco));
    const descItens = centavos(descontosItens.reduce<number>((s, d) => s + (d ?? 0), 0));
    const descVenda = lerDesconto(descontoVenda, subtotal - descItens);
    const total = centavos(subtotal - descItens - (descVenda ?? 0));
    const pct = subtotal > 0 ? ((descItens + (descVenda ?? 0)) / subtotal) * 100 : 0;
    return { subtotal, descontosItens, descItens, descVenda, total, pct, unidades: itens.reduce((s, i) => s + i.quantidade, 0) };
  }, [itens, descontoVenda]);
  const descontoInvalido = contas.descVenda === null || contas.descontosItens.some((d) => d === null);
  const podeReceber = itens.length > 0 && contas.total > 0 && !descontoInvalido && online;

  // Ler o mesmo produto de novo soma 1.
  function adicionar(item: ItemBusca) {
    setItens((lista) => {
      const existente = lista.find((i) => i.id === item.id);
      if (existente) return lista.map((i) => (i.id === item.id ? { ...i, quantidade: i.quantidade + 1 } : i));
      return [{ ...item, quantidade: 1, desconto: "", presente: false }, ...lista];
    });
  }
  const mudar = (id: string, mudanca: Partial<Item>) => setItens((lista) => lista.map((i) => (i.id === id ? { ...i, ...mudanca } : i)));

  // Vindo da Vitrine: tira o ?carrinho= do endereço sem recarregar, para atualizar a página não abrir de novo.
  useEffect(() => {
    if (carrinhoInicial && window.location.search.includes("carrinho=")) window.history.replaceState(null, "", "/pdv");
  }, [carrinhoInicial]);

  // Venda esperando (Vitrine): junta com a venda atual ou troca por ela.
  function abrirEsperando(c: CarrinhoPdv, modo: "juntar" | "trocar") {
    setItens((lista) => {
      const base = modo === "trocar" ? [] : lista;
      const novos = [...base];
      for (const i of c.itens) {
        const existente = novos.find((x) => x.id === i.id);
        if (existente) existente.quantidade += i.quantidade;
        else novos.push({ ...i, desconto: "", presente: false });
      }
      return novos.map((x) => ({ ...x }));
    });
    // O carrinho que já estava na venda deixa de valer: só o último é apagado na finalização.
    if (carrinhoId && carrinhoId !== c.id) void descartarCarrinho(carrinhoId).catch(() => undefined);
    setCarrinhoId(c.id);
    const v = vendedorDoCarrinho(c);
    if (v) setVendedor(v);
  }

  function novaVenda() {
    setItens([]);
    setCarrinhoId(null);
    setCliente(null);
    setVendedor(vendedorPadrao);
    setDescontoVenda("");
    setCpfNota("");
    setConcluida(null);
    setIdVenda(crypto.randomUUID());
    setTimeout(() => busca.current?.focus(), 0);
  }

  // Atalhos: F2 busca, F4 receber, F8 desconto da venda.
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (concluida) {
        if (e.key === "Enter") {
          e.preventDefault();
          novaVenda();
        }
        return;
      }
      if (e.key === "F2") {
        e.preventDefault();
        busca.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        if (podeReceber) setReceberAberto(true);
      } else if (e.key === "F8") {
        e.preventDefault();
        campoDesconto.current?.focus();
      }
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podeReceber, concluida]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <VendasEsperando inicial={esperando} vendaComItens={itens.length > 0} aoAbrir={abrirEsperando} />
        <Button asChild variant="ghost">
          <Link href="/vitrine">
            <Store aria-hidden />
            Vitrine
          </Link>
        </Button>
      </div>
      {!online && (
        <p role="alert" className="flex items-center gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-destructive">
          <WifiOff className="size-4" aria-hidden />
          Sem internet. A venda continua na tela; receba quando a conexão voltar.
        </p>
      )}
      {/* Celular e tablet: total e Receber sempre à mão, numa barra flutuante de vidro. */}
      {itens.length > 0 && (
        <div className="vidro-flutuante fixed inset-x-3 bottom-3 z-30 flex items-center gap-3 rounded-panel p-3 lg:hidden print:hidden">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">
              Total · {contas.unidades} {contas.unidades === 1 ? "item" : "itens"}
            </p>
            <p className="font-heading text-2xl leading-tight font-medium tracking-tight tabular-nums">{formatarMoeda(contas.total)}</p>
          </div>
          <Button size="lg" className="h-12 px-6 text-base" disabled={!podeReceber} onClick={() => setReceberAberto(true)}>
            Receber
          </Button>
        </div>
      )}
      <div className={`grid gap-4 lg:grid-cols-[1fr_340px] ${itens.length > 0 ? "pb-24 lg:pb-0" : ""}`}>
        <Card className="shadow-card">
          <CardContent className="space-y-4">
            <SeletorBusca
              id="pdv-busca"
              rotulo="Produto (F2)"
              campoRef={busca}
              autoFocus
              buscar={buscarItensVenda}
              aoEscolher={adicionar}
              ajuda="Bipe o código de barras ou digite o nome."
              renderizar={(i) => (
                <>
                  <span>
                    <span className="block">
                      {[i.marca, i.produto, i.variacao].filter(Boolean).join(" · ")}
                      {i.kit && " (kit)"}
                    </span>
                    <span className="block text-xs text-muted-foreground">{[i.ean, i.codigo].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs">
                    <span className="block font-medium">{formatarMoeda(i.preco)}</span>
                    <span className="block text-muted-foreground">Saldo {i.saldo}</span>
                  </span>
                </>
              )}
            />
            {itens.length === 0 ? (
              <p className="rounded-md border border-dashed px-3 py-10 text-center text-sm text-muted-foreground">
                Bipe o primeiro produto para começar a venda.
              </p>
            ) : (
              <ul className="divide-y" aria-label="Itens da venda">
                {itens.map((i, n) => {
                  const descricao = [i.marca, i.produto, i.variacao].filter(Boolean).join(" · ");
                  const desconto = contas.descontosItens[n];
                  const faltando = i.saldo - i.quantidade < 0;
                  return (
                    <li key={i.id} className="space-y-2 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium">
                            {descricao}
                            {i.kit && (
                              <Badge variant="outline" className="ml-2">
                                Kit
                              </Badge>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {i.ean ?? i.codigo} · {formatarMoeda(i.preco)} cada
                          </p>
                          {faltando && (
                            <p className="mt-1 flex items-center gap-1 text-xs text-warning">
                              <AlertTriangle className="size-3.5" aria-hidden />
                              Saldo {i.saldo} na loja
                              {i.saldo_outros > 0 && `; há ${i.saldo_outros} em outro local`}
                            </p>
                          )}
                        </div>
                        <p className="shrink-0 font-medium tabular-nums">{formatarMoeda(centavos(i.quantidade * i.preco - (desconto ?? 0)))}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-8"
                            aria-label={`Diminuir ${descricao}`}
                            onClick={() => mudar(i.id, { quantidade: Math.max(1, i.quantidade - 1) })}
                          >
                            <Minus aria-hidden />
                          </Button>
                          <Input
                            aria-label={`Quantidade de ${descricao}`}
                            inputMode="numeric"
                            className="h-8 w-12 text-center"
                            value={i.quantidade}
                            onChange={(e) => mudar(i.id, { quantidade: Math.min(9999, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)) })}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-8"
                            aria-label={`Aumentar ${descricao}`}
                            onClick={() => mudar(i.id, { quantidade: i.quantidade + 1 })}
                          >
                            <Plus aria-hidden />
                          </Button>
                        </div>
                        <Input
                          aria-label={`Desconto de ${descricao}`}
                          placeholder="Desconto: 0 ou 10%"
                          className="h-8 w-40"
                          value={i.desconto}
                          onChange={(e) => mudar(i.id, { desconto: e.target.value })}
                          aria-invalid={desconto === null || undefined}
                        />
                        {desconto === null && <span className="text-xs text-destructive">Desconto inválido.</span>}
                        <div className="ml-auto flex gap-1">
                          <Button
                            type="button"
                            variant={i.presente ? "secondary" : "ghost"}
                            size="sm"
                            className="h-8"
                            aria-pressed={i.presente}
                            title="Presente: sai no recibo de troca"
                            onClick={() => mudar(i.id, { presente: !i.presente })}
                          >
                            <Gift aria-hidden className={i.presente ? "text-primary" : undefined} />
                            Presente
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={`Remover ${descricao}`}
                            onClick={() => setItens((lista) => lista.filter((x) => x.id !== i.id))}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-card h-fit lg:sticky lg:top-6">
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Cliente</Label>
              {cliente ? (
                <div className="flex items-start justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                  <span>
                    <span className="block font-medium">{cliente.nome}</span>
                    <span className="block text-xs text-muted-foreground">{[cliente.telefone, cliente.email].filter(Boolean).join(" · ")}</span>
                    {cliente.fiado_vencido && <span className="block text-xs text-warning">Tem fiado vencido</span>}
                    {cliente.credito > 0 && <span className="block text-xs text-success">Crédito {formatarMoeda(cliente.credito)}</span>}
                  </span>
                  <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Tirar o cliente da venda" onClick={() => setCliente(null)}>
                    <X aria-hidden />
                  </Button>
                </div>
              ) : (
                <Button type="button" variant="outline" className="w-full justify-start" onClick={() => setClienteAberto(true)}>
                  <UserRound aria-hidden />
                  Escolher cliente (opcional)
                </Button>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vendedor">Vendedor</Label>
              <Select value={vendedor} onValueChange={setVendedor}>
                <SelectTrigger id="vendedor" className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {membros.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="desconto-venda">Desconto (F8)</Label>
                <Input
                  id="desconto-venda"
                  ref={campoDesconto}
                  placeholder="0 ou 10%"
                  className="h-9"
                  value={descontoVenda}
                  onChange={(e) => setDescontoVenda(e.target.value)}
                  aria-invalid={contas.descVenda === null || undefined}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cpf-nota">CPF na nota</Label>
                <Input
                  id="cpf-nota"
                  inputMode="numeric"
                  placeholder="Opcional"
                  className="h-9"
                  value={cpfNota}
                  onChange={(e) => setCpfNota(e.target.value.replace(/\D/g, "").slice(0, 11))}
                />
              </div>
            </div>
            {contas.descVenda === null && <p className="text-xs text-destructive">Desconto da venda inválido.</p>}
            <dl className="space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  Subtotal · {contas.unidades} {contas.unidades === 1 ? "item" : "itens"}
                </dt>
                <dd className="tabular-nums">{formatarMoeda(contas.subtotal)}</dd>
              </div>
              {contas.descItens + (contas.descVenda ?? 0) > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Desconto ({contas.pct.toFixed(1).replace(".", ",")}%)</dt>
                  <dd className="tabular-nums">− {formatarMoeda(contas.descItens + (contas.descVenda ?? 0))}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between pt-1">
                <dt className="font-medium">Total</dt>
                <dd className="font-heading text-3xl font-semibold tabular-nums">{formatarMoeda(contas.total)}</dd>
              </div>
            </dl>
            {contas.pct > limiteDesconto && papel === "caixa" && (
              <p className="text-xs text-warning">Desconto acima de {limiteDesconto}%: vai pedir o PIN de dono ou gerente.</p>
            )}
            <Button size="lg" className="h-12 w-full text-base" disabled={!podeReceber} onClick={() => setReceberAberto(true)}>
              Receber (F4)
            </Button>
            {itens.length > 0 && (
              <Button variant="ghost" className="w-full" onClick={novaVenda}>
                Limpar venda
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <EscolherCliente aberto={clienteAberto} aoFechar={() => setClienteAberto(false)} aoEscolher={setCliente} />

      {receberAberto && (
        <Receber
          aoFechar={() => {
            setReceberAberto(false);
            busca.current?.focus();
          }}
          total={contas.total}
          formas={formas}
          cliente={cliente}
          aoEscolherCliente={() => setClienteAberto(true)}
          papel={papel}
          precisaPinInicial={papel === "caixa" && (contas.pct > limiteDesconto || Boolean(cliente?.fiado_vencido))}
          aoConfirmar={async (pagamentos, pin, aceitaEmail, aceitaWhatsapp) => {
            const r = await finalizarVenda({
              id: idVenda,
              cliente_id: cliente?.id ?? null,
              vendedor_id: vendedor || null,
              cpf_nota: cpfNota,
              aceita_email: aceitaEmail,
              aceita_whatsapp: cliente?.telefone ? aceitaWhatsapp : undefined,
              desconto_venda: contas.descVenda ? String(contas.descVenda) : "",
              pin,
              carrinho_id: carrinhoId,
              itens: itens.map((i, n) => ({
                variacao_id: i.id,
                quantidade: i.quantidade,
                desconto: String(contas.descontosItens[n] ?? 0),
                presente: i.presente,
              })),
              pagamentos,
            });
            if (r.venda) {
              const nomes = Object.fromEntries(formas.map((f) => [f.id, f.nome]));
              setConcluida({
                venda: r.venda,
                links: r.links ?? { venda: null, troca: null },
                cliente: cliente ? { nome: cliente.nome, telefone: cliente.telefone, email: cliente.email } : null,
                recibo: {
                  loja,
                  numero: r.venda.numero,
                  data: new Date().toISOString(),
                  itens: itens.map((i, n) => ({
                    descricao: [i.marca, i.produto, i.variacao].filter(Boolean).join(" · "),
                    quantidade: i.quantidade,
                    preco_unitario: i.preco,
                    desconto: contas.descontosItens[n] ?? 0,
                    total: centavos(i.quantidade * i.preco - (contas.descontosItens[n] ?? 0)),
                    presente: i.presente,
                  })),
                  subtotal: contas.subtotal,
                  desconto: centavos(contas.descItens + (contas.descVenda ?? 0)),
                  total: r.venda.total,
                  pagamentos: pagamentos.map((p) => ({ nome: nomes[p.forma_id] ?? "", valor: Number(p.valor), parcelas: p.parcelas })),
                  troco: r.venda.troco,
                  cliente: cliente?.nome,
                  vendedor: membros.find((m) => m.id === vendedor)?.nome,
                },
              });
              setReceberAberto(false);
            }
            return r;
          }}
        />
      )}

      {concluida && <Conclusao concluida={concluida} aoNovaVenda={novaVenda} />}
    </div>
  );
}

function Receber({
  aoFechar,
  total,
  formas,
  cliente,
  aoEscolherCliente,
  papel,
  precisaPinInicial,
  aoConfirmar,
}: {
  aoFechar: () => void;
  total: number;
  formas: FormaPagamento[];
  cliente: ClienteBusca | null;
  // Abre a escolha de cliente por cima, sem perder os valores já digitados.
  aoEscolherCliente: () => void;
  papel: string;
  precisaPinInicial: boolean;
  aoConfirmar: (
    pagamentos: { forma_id: string; valor: string; parcelas: number; vencimento: string }[],
    pin: string,
    aceitaEmail: boolean,
    aceitaWhatsapp: boolean,
  ) => Promise<{ erro?: string; precisaPin?: boolean }>;
}) {
  // Crédito da loja (M9) só aparece com cliente que tem saldo; ele entra primeiro.
  const saldoCredito = cliente?.credito ?? 0;
  const visiveis = formas.filter((f) => f.tipo !== "credito_loja" || saldoCredito > 0);
  const dinheiro = visiveis.find((f) => f.tipo === "dinheiro");
  const credito = visiveis.find((f) => f.tipo === "credito_loja");
  const usoInicial = credito ? Math.min(saldoCredito, total) : 0;
  const [valores, setValores] = useState<Record<string, Pagamento>>(() =>
    Object.fromEntries(
      visiveis.map((f) => [
        f.id,
        {
          valor:
            f.id === credito?.id && usoInicial > 0
              ? valorParaCampo(usoInicial)
              : f.id === dinheiro?.id && total - usoInicial > 0
                ? valorParaCampo(centavos(total - usoInicial))
                : "",
          parcelas: "1",
          vencimento: hojeMais(30),
        },
      ]),
    ),
  );
  const [pin, setPin] = useState("");
  const [pedirPin, setPedirPin] = useState(precisaPinInicial);
  const [aceitaEmail, setAceitaEmail] = useState(Boolean(cliente?.aceita_email));
  const [aceitaWhatsapp, setAceitaWhatsapp] = useState(Boolean(cliente?.aceita_whatsapp));
  // Cliente escolhido com a janela aberta: os consentimentos passam a ser os dele.
  const [clienteVisto, setClienteVisto] = useState(cliente?.id ?? null);
  if ((cliente?.id ?? null) !== clienteVisto) {
    setClienteVisto(cliente?.id ?? null);
    setAceitaEmail(Boolean(cliente?.aceita_email));
    setAceitaWhatsapp(Boolean(cliente?.aceita_whatsapp));
  }
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();

  const recebido = centavos(visiveis.reduce((s, f) => s + (lerValor(valores[f.id].valor) ?? 0), 0));
  const usoCredito = credito ? (lerValor(valores[credito.id].valor) ?? 0) : 0;
  const creditoExcedido = usoCredito > saldoCredito;
  const emDinheiro = dinheiro ? (lerValor(valores[dinheiro.id].valor) ?? 0) : 0;
  const falta = centavos(Math.max(0, total - recebido));
  const troco = centavos(Math.max(0, recebido - total));
  const temFiado = visiveis.some((f) => f.tipo === "fiado" && (lerValor(valores[f.id].valor) ?? 0) > 0);
  const trocoInvalido = troco > emDinheiro;
  const fiadoSemCliente = temFiado && !cliente?.telefone;

  const mudar = (id: string, mudanca: Partial<Pagamento>) => setValores((v) => ({ ...v, [id]: { ...v[id], ...mudanca } }));
  // "Restante": zera as outras formas e põe o que falta nesta.
  function restante(id: string) {
    const outros = visiveis.filter((f) => f.id !== id).reduce((s, f) => s + (lerValor(valores[f.id].valor) ?? 0), 0);
    const limite = id === credito?.id ? saldoCredito : Infinity;
    mudar(id, { valor: valorParaCampo(Math.min(limite, Math.max(0, centavos(total - outros)))) });
  }

  function confirmar() {
    setErro(null);
    const pagamentos = visiveis
      .filter((f) => (lerValor(valores[f.id].valor) ?? 0) > 0)
      .map((f) => ({
        forma_id: f.id,
        valor: String(lerValor(valores[f.id].valor)),
        parcelas: f.tipo === "credito" ? Number(valores[f.id].parcelas) || 1 : 1,
        vencimento: f.tipo === "fiado" ? valores[f.id].vencimento : "",
      }));
    iniciar(async () => {
      const r = await aoConfirmar(pagamentos, pin, aceitaEmail, aceitaWhatsapp);
      if (r.erro) {
        setErro(r.erro);
        if (r.precisaPin && papel === "caixa") setPedirPin(true);
      }
    });
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !enviando && aoFechar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading">Receber {formatarMoeda(total)}</DialogTitle>
          <DialogDescription>Informe quanto entrou em cada forma. O troco só sai do dinheiro.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            confirmar();
          }}
        >
          <div className="space-y-3">
            {visiveis.map((f) => (
              <div key={f.id} className="grid grid-cols-[1fr_9rem_auto] items-end gap-2">
                <Label htmlFor={`pag-${f.id}`} className="pb-2">
                  {f.nome}
                  {f.tipo === "credito_loja" && <span className="block text-xs font-normal text-muted-foreground">Saldo {formatarMoeda(saldoCredito)}</span>}
                </Label>
                <Input
                  id={`pag-${f.id}`}
                  inputMode="decimal"
                  className="h-9 text-right"
                  placeholder="0,00"
                  value={valores[f.id].valor}
                  onChange={(e) => mudar(f.id, { valor: e.target.value })}
                  onFocus={(e) => e.target.select()}
                />
                <Button type="button" variant="ghost" size="sm" onClick={() => restante(f.id)}>
                  Restante
                </Button>
                {f.tipo === "credito" && (lerValor(valores[f.id].valor) ?? 0) > 0 && (
                  <div className="col-span-3 flex items-center justify-end gap-2 text-sm">
                    <Label htmlFor={`parcelas-${f.id}`}>Parcelas</Label>
                    <Select value={valores[f.id].parcelas} onValueChange={(v) => mudar(f.id, { parcelas: v })}>
                      <SelectTrigger id={`parcelas-${f.id}`} className="h-8 w-24">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 12 }, (_, n) => String(n + 1)).map((n) => (
                          <SelectItem key={n} value={n}>
                            {n}x
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {f.tipo === "fiado" && (lerValor(valores[f.id].valor) ?? 0) > 0 && (
                  <div className="col-span-3 flex items-center justify-end gap-2 text-sm">
                    <Label htmlFor={`vencimento-${f.id}`}>Vencimento</Label>
                    <Input
                      id={`vencimento-${f.id}`}
                      type="date"
                      className="h-8 w-40"
                      min={hojeMais(0)}
                      value={valores[f.id].vencimento}
                      onChange={(e) => mudar(f.id, { vencimento: e.target.value })}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <dl className="space-y-1 rounded-md bg-subtle px-3 py-2 text-sm">
            <div className="flex justify-between">
              <dt>Recebido</dt>
              <dd className="tabular-nums">{formatarMoeda(recebido)}</dd>
            </div>
            {falta > 0 ? (
              <div className="flex justify-between font-medium text-warning">
                <dt>Falta</dt>
                <dd className="tabular-nums">{formatarMoeda(falta)}</dd>
              </div>
            ) : (
              <div className="flex justify-between text-lg font-semibold">
                <dt>Troco</dt>
                <dd className="tabular-nums">{formatarMoeda(troco)}</dd>
              </div>
            )}
          </dl>
          {trocoInvalido && <p className="text-sm text-destructive">O troco passa do valor em dinheiro. Confira os valores.</p>}
          {fiadoSemCliente && (
            <div role="alert" className="space-y-2 rounded-md border border-destructive/30 bg-danger-bg px-3 py-2">
              <p className="text-sm text-destructive">
                {cliente ? `${cliente.nome} não tem telefone cadastrado. O fiado precisa de um cliente com telefone.` : "Fiado precisa de um cliente com telefone."}
              </p>
              <Button type="button" size="sm" variant="outline" className="bg-card" onClick={aoEscolherCliente}>
                <UserRound aria-hidden />
                {cliente ? "Trocar o cliente" : "Escolher ou cadastrar cliente"}
              </Button>
            </div>
          )}
          {cliente && !fiadoSemCliente && temFiado && (
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              <UserRound className="size-4" aria-hidden />
              Fiado para {cliente.nome}
              <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={aoEscolherCliente}>
                Trocar
              </Button>
            </p>
          )}
          {creditoExcedido && <p className="text-sm text-destructive">O crédito usado passa do saldo de {formatarMoeda(saldoCredito)}.</p>}
          {cliente?.email && (
            <div className="flex items-center gap-2">
              <Checkbox id="aceita-email" checked={aceitaEmail} onCheckedChange={(v) => setAceitaEmail(v === true)} />
              <Label htmlFor="aceita-email" className="font-normal">
                Cliente aceita receber o recibo por e-mail ({cliente.email})
              </Label>
            </div>
          )}
          {cliente?.telefone && (
            <div className="flex items-center gap-2">
              <Checkbox id="aceita-whatsapp" checked={aceitaWhatsapp} onCheckedChange={(v) => setAceitaWhatsapp(v === true)} />
              <Label htmlFor="aceita-whatsapp" className="font-normal">
                Cliente aceita receber recibo e avisos da loja pelo WhatsApp
              </Label>
            </div>
          )}
          {pedirPin && (
            <Campo id="pin" rotulo="PIN de dono ou gerente" ajuda="Para liberar desconto acima do limite ou fiado de cliente com conta vencida.">
              <Input
                id="pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                className="h-9 w-32"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                autoFocus
              />
            </Campo>
          )}
          <MensagemFormulario estado={erro ? { erro } : undefined} />
          <Button type="submit" size="lg" className="h-11 w-full" disabled={enviando || falta > 0 || trocoInvalido || fiadoSemCliente || creditoExcedido}>
            {enviando && <Loader2 className="animate-spin" aria-hidden />}
            Concluir venda
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EscolherCliente({
  aberto,
  aoFechar,
  aoEscolher,
}: {
  aberto: boolean;
  aoFechar: () => void;
  aoEscolher: (c: ClienteBusca) => void;
}) {
  const [novo, setNovo] = useState(false);
  const [dados, setDados] = useState({ nome: "", telefone: "", email: "", cpf: "", aceita_email: false, aceita_whatsapp: false });
  const [erro, setErro] = useState<{ mensagem: string; campo?: string } | null>(null);
  const [salvando, iniciar] = useTransition();

  function fechar() {
    setNovo(false);
    setErro(null);
    setDados({ nome: "", telefone: "", email: "", cpf: "", aceita_email: false, aceita_whatsapp: false });
    aoFechar();
  }

  function salvar() {
    iniciar(async () => {
      const r = await salvarCliente(dados);
      if (r.erro || !r.id) return setErro({ mensagem: r.erro ?? "Não foi possível salvar.", campo: r.campo });
      aoEscolher({
        id: r.id,
        nome: dados.nome.trim(),
        telefone: dados.telefone.replace(/\D/g, "") || null,
        email: dados.email.trim() || null,
        cpf: dados.cpf.replace(/\D/g, "") || null,
        aceita_email: dados.aceita_email && Boolean(dados.email.trim()),
        aceita_whatsapp: dados.aceita_whatsapp && Boolean(dados.telefone.replace(/\D/g, "")),
        fiado_aberto: 0,
        fiado_vencido: false,
        credito: 0,
      });
      fechar();
    });
  }

  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && fechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">{novo ? "Novo cliente" : "Cliente"}</DialogTitle>
          <DialogDescription>{novo ? "Telefone é obrigatório para vender fiado." : "Busque pelo nome, telefone ou CPF."}</DialogDescription>
        </DialogHeader>
        {!novo ? (
          <div className="space-y-4">
            <SeletorBusca
              id="busca-cliente"
              rotulo="Buscar cliente"
              autoFocus
              placeholder="Nome, telefone ou CPF"
              ajuda="Digite pelo menos 2 letras."
              buscar={async (t) => (await buscarClientes(t)).map((c) => ({ ...c, exato: false }))}
              aoEscolher={(c) => {
                aoEscolher(c);
                fechar();
              }}
              renderizar={(c) => (
                <>
                  <span>
                    <span className="block">{c.nome}</span>
                    <span className="block text-xs text-muted-foreground">{[c.telefone, c.email].filter(Boolean).join(" · ")}</span>
                  </span>
                  {c.fiado_aberto > 0 && (
                    <span className={c.fiado_vencido ? "text-xs text-warning" : "text-xs text-muted-foreground"}>
                      Fiado {formatarMoeda(c.fiado_aberto)}
                    </span>
                  )}
                </>
              )}
            />
            <Button variant="outline" className="w-full" onClick={() => setNovo(true)}>
              <Plus aria-hidden />
              Cadastrar novo cliente
            </Button>
          </div>
        ) : (
          <form
            className="space-y-3"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              salvar();
            }}
          >
            {(
              [
                ["nome", "Nome", true, "text"],
                ["telefone", "Telefone com DDD", false, "tel"],
                ["email", "E-mail", false, "email"],
                ["cpf", "CPF", false, "text"],
              ] as const
            ).map(([campo, rotulo, obrigatorio, tipo]) => (
              <Campo key={campo} id={`cliente-${campo}`} rotulo={rotulo} obrigatorio={obrigatorio} erro={erro?.campo === campo ? erro.mensagem : undefined}>
                <Input
                  id={`cliente-${campo}`}
                  type={tipo}
                  className="h-9"
                  value={dados[campo]}
                  onChange={(e) => setDados((d) => ({ ...d, [campo]: e.target.value }))}
                  autoFocus={campo === "nome"}
                />
              </Campo>
            ))}
            {dados.email.trim() && (
              <div className="flex items-center gap-2">
                <Checkbox id="cliente-aceita" checked={dados.aceita_email} onCheckedChange={(v) => setDados((d) => ({ ...d, aceita_email: v === true }))} />
                <Label htmlFor="cliente-aceita" className="font-normal">
                  Aceita receber recibo por e-mail
                </Label>
              </div>
            )}
            {dados.telefone.replace(/\D/g, "") && (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="cliente-aceita-whatsapp"
                  checked={dados.aceita_whatsapp}
                  onCheckedChange={(v) => setDados((d) => ({ ...d, aceita_whatsapp: v === true }))}
                />
                <Label htmlFor="cliente-aceita-whatsapp" className="font-normal">
                  Aceita receber recibo e avisos da loja pelo WhatsApp
                </Label>
              </div>
            )}
            <MensagemFormulario estado={erro && !erro.campo ? { erro: erro.mensagem } : undefined} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setNovo(false)}>
                Voltar à busca
              </Button>
              <Button type="submit" disabled={salvando}>
                {salvando && <Loader2 className="animate-spin" aria-hidden />}
                Salvar e usar na venda
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// Venda concluída: o que a tela de conclusão precisa para imprimir e enviar o recibo (M5).
type Concluida = {
  venda: ResultadoVenda;
  recibo: DadosRecibo;
  links: LinksVenda;
  cliente: { nome: string; telefone: string | null; email: string | null } | null;
};

function Conclusao({ concluida, aoNovaVenda }: { concluida: Concluida; aoNovaVenda: () => void }) {
  const [imprimir, setImprimir] = useState<"venda" | "troca" | null>(null);
  const temPresente = concluida.recibo.itens.some((i) => i.presente);

  // Mostra só o recibo escolhido e abre a impressão do navegador.
  useEffect(() => {
    if (!imprimir) return;
    const t = setTimeout(() => {
      window.print();
      setImprimir(null);
    }, 50);
    return () => clearTimeout(t);
  }, [imprimir]);

  return (
    <Dialog open onOpenChange={(a) => !a && aoNovaVenda()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-heading">
            <CheckCircle2 className="size-5 text-success" aria-hidden />
            Venda {String(concluida.venda.numero).padStart(6, "0")} concluída
          </DialogTitle>
          <DialogDescription>Total {formatarMoeda(concluida.venda.total)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {concluida.venda.troco > 0 && (
            <div className="rounded-md bg-success-bg px-4 py-3 text-center">
              <p className="text-sm text-success">Troco</p>
              <p className="font-heading text-4xl font-semibold text-success">{formatarMoeda(concluida.venda.troco)}</p>
            </div>
          )}
          {concluida.venda.avisos.length > 0 && (
            <div className="rounded-xl border border-warning/20 bg-warning-bg px-4 py-3 text-sm">
              <p className="flex items-center gap-1 font-medium">
                <AlertTriangle className="size-4 text-warning" aria-hidden />
                Estoque ficou negativo
              </p>
              <ul className="mt-1 list-inside list-disc">
                {concluida.venda.avisos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setImprimir("venda")}>
              <Printer aria-hidden />
              Imprimir recibo
            </Button>
            {temPresente && (
              <Button variant="outline" onClick={() => setImprimir("troca")}>
                <Gift aria-hidden />
                Recibo de troca
              </Button>
            )}
            <Button variant="ghost" asChild>
              <Link href={`/vendas/${concluida.venda.id}`}>Ver venda</Link>
            </Button>
          </div>
          {concluida.links.venda ? (
            <AcoesRecibo
              alvo={{ tipo: "venda", venda: concluida.venda.id }}
              link={concluida.links.venda.link}
              loja={concluida.recibo.loja.nome}
              cliente={concluida.cliente}
              automatico
            />
          ) : (
            <p className="text-sm text-muted-foreground">O link do recibo digital não ficou pronto. Envie depois pela tela da venda.</p>
          )}
          <Button size="lg" className="w-full" onClick={aoNovaVenda} autoFocus>
            Nova venda (Enter)
          </Button>
        </div>
        {/* Fora do diálogo, para a impressão não herdar a posição dele. */}
        {imprimir &&
          createPortal(
            <Recibo
              dados={{ ...concluida.recibo, qr: (imprimir === "troca" ? concluida.links.troca : concluida.links.venda)?.qr }}
              troca={imprimir === "troca"}
            />,
            document.body,
          )}
      </DialogContent>
    </Dialog>
  );
}
