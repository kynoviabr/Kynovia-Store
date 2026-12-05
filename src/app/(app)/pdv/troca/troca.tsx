"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, Loader2, Printer, Search, ShoppingCart, UserRound } from "lucide-react";
import { Campo, MensagemFormulario } from "@/components/formulario";
import { AcoesRecibo } from "@/components/acoes-recibo";
import type { LinkRecibo } from "@/lib/recibos";
import { ComprovanteDevolucao, type DadosComprovante, type DadosRecibo } from "@/components/recibo";
import { SeletorBusca } from "@/components/seletor-busca";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { centavos, type DetalheTroca, type FormaPagamento, type ResultadoDevolucao } from "@/lib/pdv";
import { buscarClientes, buscarVendasTroca, detalheTroca, registrarDevolucao, type VendaTroca } from "../actions";
import { EscolherCliente } from "../pdv";

type Linha = { quantidade: string; estado: "lacrado" | "defeito" };
type Destino = "troca" | "credito" | "reembolso";

export function Troca({
  vendaInicial,
  papel,
  formas,
  loja,
}: {
  vendaInicial: DetalheTroca | null;
  papel: string;
  formas: FormaPagamento[];
  loja: DadosRecibo["loja"];
}) {
  const [venda, setVenda] = useState<DetalheTroca | null>(vendaInicial);
  const [lista, setLista] = useState<VendaTroca[] | null>(null);
  const [numero, setNumero] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [buscando, iniciar] = useTransition();

  function abrir(id: string) {
    iniciar(async () => {
      const d = await detalheTroca(id);
      if (!d) return setAviso("Venda não encontrada.");
      setVenda(d);
      setLista(null);
      setAviso(null);
    });
  }

  function buscarNumero() {
    const n = Number(numero.replace(/\D/g, ""));
    if (!n) return setAviso("Digite o número da venda.");
    iniciar(async () => {
      const r = await buscarVendasTroca(n, null);
      if (!r.length) return setAviso(`Venda ${String(n).padStart(6, "0")} não encontrada.`);
      const d = await detalheTroca(r[0].id);
      setVenda(d);
      setAviso(null);
    });
  }

  if (venda) {
    return <Devolucao key={venda.id} venda={venda} papel={papel} formas={formas} loja={loja} aoVoltar={() => setVenda(null)} />;
  }

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-heading text-base">Qual venda?</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            buscarNumero();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="numero">Número da venda (está no recibo)</Label>
            <div className="relative">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-texto-suave" aria-hidden />
              <Input id="numero" inputMode="numeric" autoFocus className="h-9 w-48 pl-8" value={numero} onChange={(e) => setNumero(e.target.value)} />
            </div>
          </div>
          <Button type="submit" variant="outline" className="h-9" disabled={buscando}>
            {buscando && <Loader2 className="animate-spin" aria-hidden />}
            Buscar
          </Button>
        </form>
        <div className="max-w-md">
          <SeletorBusca
            id="troca-cliente"
            rotulo="Ou pelo cliente"
            placeholder="Nome, telefone ou CPF"
            ajuda="Mostra as compras do cliente."
            buscar={async (t) => (await buscarClientes(t)).map((c) => ({ ...c, exato: false }))}
            aoEscolher={(c) =>
              iniciar(async () => {
                const r = await buscarVendasTroca(null, c.id);
                setLista(r);
                setAviso(r.length ? null : `${c.nome} não tem compras registradas.`);
              })
            }
            renderizar={(c) => (
              <span>
                <span className="block">{c.nome}</span>
                <span className="block text-xs text-muted-foreground">{c.telefone}</span>
              </span>
            )}
          />
        </div>
        <MensagemFormulario estado={aviso ? { erro: aviso } : undefined} />
        {lista && lista.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Venda</TableHead>
                <TableHead>Data</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lista.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-mono">
                    {String(v.numero).padStart(6, "0")}
                    {v.estado === "cancelada" && (
                      <Badge variant="outline" className="ml-2 text-muted-foreground">
                        Cancelada
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>{formatarDataHora(v.criada_em)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarMoeda(v.total)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" disabled={v.estado !== "concluida"} onClick={() => abrir(v.id)}>
                      Escolher
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function Devolucao({
  venda,
  papel,
  formas,
  loja,
  aoVoltar,
}: {
  venda: DetalheTroca;
  papel: string;
  formas: FormaPagamento[];
  loja: DadosRecibo["loja"];
  aoVoltar: () => void;
}) {
  const [id] = useState(() => crypto.randomUUID());
  const [linhas, setLinhas] = useState<Record<number, Linha>>(() =>
    Object.fromEntries(venda.itens.map((i) => [i.item_id, { quantidade: "0", estado: "lacrado" as const }])),
  );
  const [cliente, setCliente] = useState(venda.cliente);
  const [destino, setDestino] = useState<Destino>("troca");
  const reembolsaveis = formas.filter((f) => !["fiado", "credito_loja"].includes(f.tipo));
  const [forma, setForma] = useState(reembolsaveis.find((f) => f.tipo === "dinheiro")?.id ?? reembolsaveis[0]?.id ?? "");
  const [pin, setPin] = useState("");
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoTela | null>(null);
  const [escolher, setEscolher] = useState(false);
  const [enviando, iniciar] = useTransition();

  const escolhidos = venda.itens
    .map((i) => ({ i, q: Math.min(i.disponivel, Number(linhas[i.item_id]?.quantidade) || 0), estado: linhas[i.item_id]?.estado ?? "lacrado" }))
    .filter((x) => x.q > 0);
  const total = centavos(escolhidos.reduce((s, x) => s + x.i.valor_unitario * x.q, 0));
  const temDefeito = escolhidos.some((x) => x.estado === "defeito");
  const abateFiado = Math.min(total, venda.fiado_aberto);
  const resto = centavos(total - abateFiado);
  const precisaCliente = destino !== "reembolso" && resto > 0 && !cliente;
  const precisaPin = papel === "caixa" && (venda.fora_prazo || temDefeito || (destino === "reembolso" && resto > 0));

  function confirmar() {
    setErro(null);
    iniciar(async () => {
      const r = await registrarDevolucao({
        id,
        venda_id: venda.id,
        cliente_id: cliente?.id ?? null,
        destino: destino === "reembolso" ? "reembolso" : "credito",
        forma_reembolso: destino === "reembolso" ? forma : null,
        pin,
        observacao,
        itens: escolhidos.map((x) => ({ item_id: x.i.item_id, quantidade: x.q, estado: x.estado })),
      });
      if (r.erro || !r.resultado) return setErro(r.erro ?? "Não foi possível registrar.");
      setResultado({
        r: r.resultado,
        venda: venda.id,
        link: r.link ?? null,
        cliente: cliente ? { nome: cliente.nome, telefone: cliente.telefone, email: cliente.email } : null,
        comprovante: {
          loja,
          venda: venda.numero,
          data: new Date().toISOString(),
          itens: escolhidos.map((x) => ({ descricao: x.i.descricao, quantidade: x.q, estado: x.estado, valor: centavos(x.i.valor_unitario * x.q) })),
          valor: r.resultado.valor,
          fiado: r.resultado.fiado,
          credito: r.resultado.credito,
          reembolso: r.resultado.reembolso,
          formaReembolso: formas.find((f) => f.id === forma)?.nome,
          saldoCredito: r.resultado.saldo_credito,
          cliente: cliente?.nome,
          qr: r.link?.qr,
        },
      });
    });
  }

  if (resultado) return <Concluida resultado={resultado} troca={destino === "troca"} />;

  return (
    <div className="space-y-4">
      <EscolherCliente
        aberto={escolher}
        aoFechar={() => setEscolher(false)}
        aoEscolher={(c) => setCliente({ id: c.id, nome: c.nome, telefone: c.telefone, email: c.email })}
      />
      <Card className="shadow-card">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="font-heading text-base">
              Venda {String(venda.numero).padStart(6, "0")} · {formatarDataHora(venda.criada_em)}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Total {formatarMoeda(venda.total)} · há {venda.dias} {venda.dias === 1 ? "dia" : "dias"}
              {venda.fiado_aberto > 0 && ` · fiado em aberto ${formatarMoeda(venda.fiado_aberto)}`}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={aoVoltar}>
            Trocar de venda
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {venda.fora_prazo && (
            <p className="flex items-start gap-2 rounded-xl border border-warning/20 bg-warning-bg px-4 py-3 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              Passou do prazo de troca de {venda.prazo} dias. Precisa da liberação de dono ou gerente.
            </p>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead className="w-28">Devolver</TableHead>
                <TableHead className="w-44">Estado</TableHead>
                <TableHead className="w-28 text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {venda.itens.map((i) => {
                const l = linhas[i.item_id];
                const q = Math.min(i.disponivel, Number(l?.quantidade) || 0);
                return (
                  <TableRow key={i.item_id} className="align-top">
                    <TableCell className="whitespace-normal">
                      <p className="font-medium">
                        {i.descricao}
                        {i.kit && (
                          <Badge variant="outline" className="ml-2">
                            Kit
                          </Badge>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Vendido {i.quantidade}
                        {i.devolvido > 0 && ` · já devolvido ${i.devolvido}`} · {formatarMoeda(i.valor_unitario)} cada
                      </p>
                    </TableCell>
                    <TableCell>
                      {i.disponivel > 0 ? (
                        <Input
                          aria-label={`Quantidade de ${i.descricao} a devolver`}
                          inputMode="numeric"
                          className="h-8 w-20"
                          value={l?.quantidade ?? "0"}
                          onChange={(e) =>
                            setLinhas((s) => ({ ...s, [i.item_id]: { ...s[i.item_id], quantidade: e.target.value.replace(/\D/g, "").slice(0, 4) } }))
                          }
                        />
                      ) : (
                        <span className="text-sm text-muted-foreground">Tudo devolvido</span>
                      )}
                      {Number(l?.quantidade) > i.disponivel && <p className="mt-1 text-xs text-destructive">Máximo {i.disponivel}.</p>}
                    </TableCell>
                    <TableCell>
                      {i.disponivel > 0 && (
                        <Select
                          value={l?.estado ?? "lacrado"}
                          onValueChange={(v) => setLinhas((s) => ({ ...s, [i.item_id]: { ...s[i.item_id], estado: v as Linha["estado"] } }))}
                        >
                          <SelectTrigger className="h-8 w-full" aria-label={`Estado de ${i.descricao}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="lacrado">Lacrado</SelectItem>
                            <SelectItem value="defeito">Aberto com defeito</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{q > 0 ? formatarMoeda(centavos(i.valor_unitario * q)) : "—"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <p className="text-xs text-muted-foreground">
            Lacrado volta ao estoque. Aberto só é aceito com defeito: não volta ao estoque e vira perda. Aberto sem defeito não é trocado.
          </p>
        </CardContent>
      </Card>

      {escolhidos.length > 0 && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Devolver {formatarMoeda(total)}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {abateFiado > 0 && (
              <p className="text-sm">
                {formatarMoeda(abateFiado)} abate o fiado em aberto desta venda.
                {resto > 0 ? ` Sobram ${formatarMoeda(resto)}.` : " Não sobra valor para devolver."}
              </p>
            )}
            {resto > 0 && (
              <RadioGroup value={destino} onValueChange={(v) => setDestino(v as Destino)} className="space-y-2">
                {(
                  [
                    ["troca", "Trocar por outro produto", "O valor vira crédito e você segue para o PDV com o cliente."],
                    ["credito", "Crédito na loja", "O cliente usa o crédito numa próxima compra."],
                    ["reembolso", "Devolver o dinheiro", "Dinheiro, Pix ou estorno no cartão. Precisa de dono ou gerente."],
                  ] as const
                ).map(([valor, rotulo, ajuda]) => (
                  <div key={valor} className="flex items-start gap-2">
                    <RadioGroupItem id={`destino-${valor}`} value={valor} className="mt-0.5" />
                    <Label htmlFor={`destino-${valor}`} className="block font-normal">
                      <span className="block font-medium">{rotulo}</span>
                      <span className="block text-muted-foreground">{ajuda}</span>
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            )}
            {destino !== "reembolso" && resto > 0 && (
              <div className="space-y-1.5">
                <Label>Cliente que recebe o crédito</Label>
                {cliente ? (
                  <p className="flex items-center gap-2 text-sm">
                    <UserRound className="size-4 text-texto-suave" aria-hidden />
                    {cliente.nome}
                    {!venda.cliente && (
                      <Button size="sm" variant="ghost" onClick={() => setCliente(null)}>
                        Trocar
                      </Button>
                    )}
                  </p>
                ) : (
                  <div className="space-y-1">
                    <Button type="button" variant="outline" onClick={() => setEscolher(true)}>
                      <UserRound aria-hidden />
                      Escolher ou cadastrar cliente
                    </Button>
                    {precisaCliente && <p className="text-xs text-destructive">A venda não tinha cliente. Escolha quem recebe o crédito.</p>}
                  </div>
                )}
              </div>
            )}
            {destino === "reembolso" && resto > 0 && (
              <Campo id="forma-reembolso" rotulo="Como devolve" obrigatorio>
                <Select value={forma} onValueChange={setForma}>
                  <SelectTrigger id="forma-reembolso" className="h-9 w-60">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {reembolsaveis.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Campo>
            )}
            <Campo id="observacao" rotulo="Observação" ajuda="Opcional. Ex.: defeito na válvula.">
              <Textarea id="observacao" maxLength={300} rows={2} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
            </Campo>
            {precisaPin && (
              <Campo id="pin" rotulo="PIN de dono ou gerente" ajuda="Para produto com defeito, fora do prazo ou devolução em dinheiro.">
                <Input
                  id="pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  className="h-9 w-32"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
              </Campo>
            )}
            <MensagemFormulario estado={erro ? { erro } : undefined} />
            <Button size="lg" onClick={confirmar} disabled={enviando || precisaCliente || (destino === "reembolso" && resto > 0 && !forma)}>
              {enviando && <Loader2 className="animate-spin" aria-hidden />}
              Registrar devolução
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// Resultado da devolução com o link do comprovante digital (M5).
type ResultadoTela = {
  r: ResultadoDevolucao;
  comprovante: DadosComprovante;
  venda: string;
  link: LinkRecibo | null;
  cliente: { nome: string; telefone: string | null; email: string | null } | null;
};

function Concluida({ resultado, troca }: { resultado: ResultadoTela; troca: boolean }) {
  const [imprimir, setImprimir] = useState(false);
  const { r } = resultado;
  useEffect(() => {
    if (!imprimir) return;
    const t = setTimeout(() => {
      window.print();
      setImprimir(false);
    }, 50);
    return () => clearTimeout(t);
  }, [imprimir]);

  return (
    <Card className="shadow-card">
      <CardContent className="space-y-4">
        <p role="status" className="flex items-center gap-2 rounded-xl border border-success/20 bg-success-bg px-4 py-3 text-sm text-success">
          <CheckCircle2 className="size-4" aria-hidden />
          Devolução registrada: {formatarMoeda(r.valor)}.
        </p>
        <dl className="space-y-1 text-sm">
          {r.fiado > 0 && (
            <div className="flex justify-between">
              <dt>Abatido do fiado</dt>
              <dd className="tabular-nums">{formatarMoeda(r.fiado)}</dd>
            </div>
          )}
          {r.credito > 0 && (
            <div className="flex justify-between">
              <dt>Crédito do cliente</dt>
              <dd className="tabular-nums">
                {formatarMoeda(r.credito)} (saldo {formatarMoeda(r.saldo_credito ?? 0)})
              </dd>
            </div>
          )}
          {r.reembolso > 0 && (
            <div className="flex justify-between font-medium">
              <dt>Entregar ao cliente</dt>
              <dd className="tabular-nums">{formatarMoeda(r.reembolso)}</dd>
            </div>
          )}
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setImprimir(true)}>
            <Printer aria-hidden />
            Imprimir comprovante
          </Button>
          {troca && r.cliente_id && r.credito > 0 ? (
            <Button asChild>
              <Link href={`/pdv?cliente=${r.cliente_id}`}>
                <ShoppingCart aria-hidden />
                Escolher o produto novo
              </Link>
            </Button>
          ) : (
            <Button asChild>
              <Link href="/pdv">Voltar ao PDV</Link>
            </Button>
          )}
          <Button asChild variant="ghost">
            <Link href="/pdv/troca">Nova troca</Link>
          </Button>
        </div>
        {resultado.link && (
          <AcoesRecibo
            alvo={{ tipo: "devolucao", venda: resultado.venda, devolucao: r.id }}
            link={resultado.link.link}
            loja={resultado.comprovante.loja.nome}
            cliente={resultado.cliente}
          />
        )}
      </CardContent>
      {imprimir && createPortal(<ComprovanteDevolucao dados={resultado.comprovante} />, document.body)}
    </Card>
  );
}
