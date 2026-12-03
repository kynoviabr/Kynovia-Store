"use client";

import { useActionState, useState } from "react";
import { ArrowRightLeft, SlidersHorizontal } from "lucide-react";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, useDialogoComAcao, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Local } from "@/lib/estoque";
import { ajustarEstoque, definirMinimo, transferirEstoque } from "../actions";

const inicial: EstadoFormulario = {};

function SeletorLocal({
  id,
  rotulo,
  locais,
  valor,
  aoMudar,
  erro,
}: {
  id: string;
  rotulo: string;
  locais: Local[];
  valor: string;
  aoMudar: (v: string) => void;
  erro?: string;
}) {
  return (
    <Campo id={id} rotulo={rotulo} obrigatorio erro={erro}>
      <input type="hidden" name={id} value={valor} />
      <Select value={valor} onValueChange={aoMudar}>
        <SelectTrigger id={id} className="h-9 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {locais.map((l) => (
            <SelectItem key={l.id} value={l.id}>
              {l.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Campo>
  );
}

export function Ajustar({ variacao, locais, saldos }: { variacao: string; locais: Local[]; saldos: Record<string, number> }) {
  const [estado, acao] = useActionState(ajustarEstoque, inicial);
  const dialogo = useDialogoComAcao(estado);
  const [local, setLocal] = useState(locais.find((l) => l.padrao)?.id ?? locais[0]?.id ?? "");
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <SlidersHorizontal aria-hidden />
          Ajustar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Ajustar estoque</DialogTitle>
          <DialogDescription>Informe quantas unidades existem de fato. A diferença fica registrada com o motivo.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="variacao" value={variacao} />
          <SeletorLocal id="local" rotulo="Local" locais={locais} valor={local} aoMudar={setLocal} />
          <p className="text-sm text-muted-foreground">Saldo atual neste local: {saldos[local] ?? 0}</p>
          <CampoTexto
            id="quantidade"
            rotulo="Quantidade correta"
            obrigatorio
            inputMode="numeric"
            defaultValue={estado.valores?.quantidade}
            erro={estado.campos?.quantidade}
          />
          <Campo id="motivo" rotulo="Motivo" obrigatorio erro={estado.campos?.motivo}>
            <Textarea id="motivo" name="motivo" maxLength={300} defaultValue={estado.valores?.motivo} aria-invalid={Boolean(estado.campos?.motivo) || undefined} />
          </Campo>
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Salvar ajuste</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Transferir({ variacao, locais, saldos }: { variacao: string; locais: Local[]; saldos: Record<string, number> }) {
  const [estado, acao] = useActionState(transferirEstoque, inicial);
  const dialogo = useDialogoComAcao(estado);
  const padrao = locais.find((l) => l.padrao)?.id ?? locais[0]?.id ?? "";
  const [origem, setOrigem] = useState(padrao);
  const [destino, setDestino] = useState(locais.find((l) => l.id !== padrao)?.id ?? "");
  if (locais.length < 2) return null;
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <ArrowRightLeft aria-hidden />
          Transferir
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Transferir entre locais</DialogTitle>
          <DialogDescription>O total e o custo não mudam. A transferência fica no histórico.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="variacao" value={variacao} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SeletorLocal id="origem" rotulo="De" locais={locais} valor={origem} aoMudar={setOrigem} />
            <SeletorLocal id="destino" rotulo="Para" locais={locais} valor={destino} aoMudar={setDestino} erro={estado.campos?.destino} />
          </div>
          <p className="text-sm text-muted-foreground">Disponível na origem: {saldos[origem] ?? 0}</p>
          <CampoTexto
            id="quantidade"
            rotulo="Quantidade"
            obrigatorio
            inputMode="numeric"
            defaultValue={estado.valores?.quantidade}
            erro={estado.campos?.quantidade}
          />
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Transferir</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Minimo({ variacao, minimo }: { variacao: string; minimo: number | null }) {
  const [estado, acao] = useActionState(definirMinimo, inicial);
  return (
    <form action={acao} className="space-y-2" noValidate>
      <input type="hidden" name="variacao" value={variacao} />
      <div className="flex items-end gap-2">
        <div className="w-40">
          <CampoTexto
            id="minimo"
            rotulo="Estoque mínimo"
            inputMode="numeric"
            defaultValue={estado.valores?.minimo ?? (minimo === null ? "" : String(minimo))}
            erro={estado.campos?.minimo}
          />
        </div>
        <BotaoEnviar size="default" variant="outline" className="mb-[1px]">
          Salvar
        </BotaoEnviar>
      </div>
      <p className="text-xs text-muted-foreground">Soma de todos os locais. Deixe em branco para não acompanhar.</p>
      <MensagemFormulario estado={estado.campos ? undefined : estado} />
    </form>
  );
}
