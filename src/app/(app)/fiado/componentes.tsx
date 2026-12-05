"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { CalendarClock, CircleSlash, HandCoins, MessageCircle, Search } from "lucide-react";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, useDialogoComAcao, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FAIXAS, SITUACOES, dataCurta, mensagemCobranca, type FiadoLinha } from "@/lib/fiado";
import { formatarMoeda } from "@/lib/formatos";
import { valorParaCampo, type FormaPagamento } from "@/lib/pdv";
import { lerCelular, linkWhatsapp } from "@/lib/recibos";
import { mudarVencimento, perdoarFiado, receberTudo, registrarCobranca } from "./actions";
import { FormularioFiltro } from "@/components/formulario-filtro";

const TODAS = "todas";

// Filtros da lista: vão no endereço da página (formulário GET), para voltar à mesma visão.
export function FiltrosFiado({
  situacao,
  faixa,
  q,
  de,
  ate,
  agrupar,
  ordem,
  hoje,
}: {
  situacao: string;
  faixa: string;
  q: string;
  de: string;
  ate: string;
  agrupar: boolean;
  ordem: string;
  hoje: string;
}) {
  const [v, setV] = useState({ situacao, faixa: faixa || TODAS, ordem, agrupar });
  const filtrado = situacao !== "todos" || Boolean(faixa || q || de || ate);
  return (
    <FormularioFiltro action="/fiado" className="flex flex-wrap items-end gap-3" role="search">
      <div className="min-w-52 flex-1 space-y-1.5">
        <Label htmlFor="q">Cliente</Label>
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-texto-suave" aria-hidden />
          <Input id="q" name="q" defaultValue={q} placeholder="Nome ou telefone" className="h-9 pl-8" maxLength={100} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filtro-situacao">Situação</Label>
        <input type="hidden" name="situacao" value={v.situacao} />
        <Select value={v.situacao} onValueChange={(x) => setV((s) => ({ ...s, situacao: x }))}>
          <SelectTrigger id="filtro-situacao" className="h-9 w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(SITUACOES).map(([k, nome]) => (
              <SelectItem key={k} value={k}>
                {nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filtro-faixa">Atraso</Label>
        <input type="hidden" name="faixa" value={v.faixa === TODAS ? "" : v.faixa} />
        <Select value={v.faixa} onValueChange={(x) => setV((s) => ({ ...s, faixa: x }))}>
          <SelectTrigger id="filtro-faixa" className="h-9 w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODAS}>Todas as faixas</SelectItem>
            {Object.entries(FAIXAS).map(([k, nome]) => (
              <SelectItem key={k} value={k}>
                {nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="de">Venda de</Label>
        <Input id="de" name="de" type="date" defaultValue={de} max={hoje} className="h-9 w-40" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ate">até</Label>
        <Input id="ate" name="ate" type="date" defaultValue={ate} max={hoje} className="h-9 w-40" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filtro-ordem">Ordem</Label>
        <input type="hidden" name="ordem" value={v.ordem} />
        <Select value={v.ordem} onValueChange={(x) => setV((s) => ({ ...s, ordem: x }))}>
          <SelectTrigger id="filtro-ordem" className="h-9 w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="atraso">Mais atrasado</SelectItem>
            <SelectItem value="valor">Maior valor</SelectItem>
            <SelectItem value="cliente">Cliente (A–Z)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex h-9 items-center gap-2">
        {v.agrupar && <input type="hidden" name="agrupar" value="1" />}
        <Checkbox id="agrupar" checked={v.agrupar} onCheckedChange={(x) => setV((s) => ({ ...s, agrupar: x === true }))} />
        <Label htmlFor="agrupar" className="font-normal">
          Agrupar por cliente
        </Label>
      </div>
      <Button type="submit" variant="outline" className="h-9">
        Filtrar
      </Button>
      {filtrado && (
        <Button asChild variant="ghost" className="h-9">
          <Link href={agrupar ? "/fiado?agrupar=1" : "/fiado"}>Limpar filtros</Link>
        </Button>
      )}
    </FormularioFiltro>
  );
}

// Abre o WhatsApp com a mensagem pronta e grava quem cobrou e quando.
export function BotaoCobrar({
  cliente,
  nome,
  telefone,
  loja,
  fiados,
}: {
  cliente: string;
  nome: string;
  telefone: string | null;
  loja: string;
  fiados: Pick<FiadoLinha, "aberto" | "venda_em" | "vencimento" | "dias">[];
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [, iniciar] = useTransition();
  const celular = lerCelular(telefone ?? "");
  if (!celular)
    return (
      <Button type="button" size="sm" variant="outline" disabled title="Cliente sem celular">
        <MessageCircle aria-hidden />
        <span className="sr-only sm:not-sr-only">Sem celular</span>
      </Button>
    );
  return (
    <span className="inline-flex flex-col items-end">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          // Abre antes de qualquer espera, para o navegador não bloquear a janela.
          window.open(linkWhatsapp(celular, mensagemCobranca(loja, nome, fiados)), "_blank", "noopener,noreferrer");
          iniciar(async () => {
            const r = await registrarCobranca(cliente).catch(() => ({ erro: "Sem conexão." }));
            setErro(r.erro ?? null);
          });
        }}
      >
        <MessageCircle aria-hidden />
        Cobrar
      </Button>
      {erro && (
        <span role="alert" className="mt-1 text-xs text-destructive">
          A cobrança abriu, mas não ficou registrada.
        </span>
      )}
    </span>
  );
}

export function ReceberTudo({ cliente, nome, aberto, formas }: { cliente: string; nome: string; aberto: number; formas: FormaPagamento[] }) {
  const [estado, acao] = useActionState(receberTudo, {} as EstadoFormulario);
  const dialogo = useDialogoComAcao(estado);
  const [forma, setForma] = useState(formas.find((f) => f.tipo === "dinheiro")?.id ?? formas[0]?.id ?? "");
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button size="sm">
          <HandCoins aria-hidden />
          Receber tudo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Receber de {nome}</DialogTitle>
          <DialogDescription>
            Em aberto: {formatarMoeda(aberto)}. O valor quita primeiro o fiado que vence antes. Entra no caixa aberto.
          </DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="cliente" value={cliente} />
          <input type="hidden" name="forma" value={forma} />
          <CampoTexto
            id="valor"
            rotulo="Valor recebido (R$)"
            obrigatorio
            inputMode="decimal"
            defaultValue={estado.valores?.valor ?? valorParaCampo(aberto)}
            erro={estado.campos?.valor}
          />
          <Campo id="forma-receber-tudo" rotulo="Como pagou" obrigatorio erro={estado.campos?.forma}>
            <Select value={forma} onValueChange={setForma}>
              <SelectTrigger id="forma-receber-tudo" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {formas.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Registrar recebimento</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MudarVencimento({ fiado, vencimento, hoje }: { fiado: string; vencimento: string; hoje: string }) {
  const [estado, acao] = useActionState(mudarVencimento, {} as EstadoFormulario);
  const dialogo = useDialogoComAcao(estado);
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button size="icon-sm" variant="ghost" title="Mudar vencimento">
          <CalendarClock aria-hidden />
          <span className="sr-only">Mudar vencimento</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Mudar vencimento</DialogTitle>
          <DialogDescription>Vence hoje em {dataCurta(vencimento)}. A mudança fica no histórico do fiado.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="fiado" value={fiado} />
          <CampoTexto
            id="vencimento"
            rotulo="Novo vencimento"
            obrigatorio
            type="date"
            min={hoje}
            defaultValue={estado.valores?.vencimento}
            erro={estado.campos?.vencimento}
          />
          <Campo id="motivo-vencimento" rotulo="Motivo" obrigatorio erro={estado.campos?.motivo}>
            <Textarea id="motivo-vencimento" name="motivo" maxLength={300} defaultValue={estado.valores?.motivo} />
          </Campo>
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Salvar vencimento</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DarBaixa({ fiado, cliente, aberto }: { fiado: string; cliente: string; aberto: number }) {
  const [estado, acao] = useActionState(perdoarFiado, {} as EstadoFormulario);
  const dialogo = useDialogoComAcao(estado);
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button size="icon-sm" variant="ghost" title="Dar baixa">
          <CircleSlash aria-hidden />
          <span className="sr-only">Dar baixa</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Dar baixa em {formatarMoeda(aberto)}</DialogTitle>
          <DialogDescription>
            {cliente} deixa de dever este valor. Não mexe no caixa nem na receita, e não dá para desfazer. Se pagar depois, lance como
            suprimento no caixa.
          </DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="fiado" value={fiado} />
          <Campo id="motivo-baixa" rotulo="Motivo" obrigatorio erro={estado.campos?.motivo}>
            <Textarea id="motivo-baixa" name="motivo" maxLength={300} defaultValue={estado.valores?.motivo} />
          </Campo>
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar variant="destructive" className="w-full">
            Dar baixa
          </BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}
