"use client";

import { useActionState, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, useDialogoComAcao, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { formatarMoeda } from "@/lib/formatos";
import { abrirCaixa, fecharCaixa, movimentarCaixa } from "../pdv/actions";

export function AberturaCaixa() {
  const [estado, acao] = useActionState(abrirCaixa, {} as EstadoFormulario);
  return (
    <form action={acao} className="max-w-sm space-y-4" noValidate>
      <CampoTexto
        id="fundo"
        rotulo="Fundo de troco (R$)"
        inputMode="decimal"
        placeholder="0,00"
        defaultValue={estado.valores?.fundo}
        erro={estado.campos?.fundo}
        ajuda="Dinheiro que está na gaveta para o troco."
        autoFocus
      />
      <MensagemFormulario estado={estado.erro ? estado : undefined} />
      <BotaoEnviar>Abrir caixa</BotaoEnviar>
    </form>
  );
}

export function MovimentoCaixa({ tipo }: { tipo: "sangria" | "suprimento" }) {
  const [estado, acao] = useActionState(movimentarCaixa, {} as EstadoFormulario);
  const dialogo = useDialogoComAcao(estado);
  const sangria = tipo === "sangria";
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button variant="outline">
          {sangria ? <ArrowUpFromLine aria-hidden /> : <ArrowDownToLine aria-hidden />}
          {sangria ? "Sangria" : "Suprimento"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">{sangria ? "Sangria" : "Suprimento"}</DialogTitle>
          <DialogDescription>{sangria ? "Dinheiro que sai da gaveta (ex.: depósito no banco)." : "Dinheiro que entra para reforçar o troco."}</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="tipo" value={tipo} />
          <CampoTexto id="valor" rotulo="Valor (R$)" obrigatorio inputMode="decimal" defaultValue={estado.valores?.valor} erro={estado.campos?.valor} />
          <Campo id="motivo" rotulo="Motivo" obrigatorio erro={estado.campos?.motivo}>
            <Textarea id="motivo" name="motivo" maxLength={200} defaultValue={estado.valores?.motivo} />
          </Campo>
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Registrar</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function FechamentoCaixa({ esperado }: { esperado: number }) {
  const [estado, acao] = useActionState(fecharCaixa, {});
  const [confirmar, setConfirmar] = useState(false);
  if (estado.resultado) {
    const d = estado.resultado.diferenca;
    return (
      <div role="status" className="space-y-1 rounded-md border px-4 py-3">
        <p className="font-medium">Caixa fechado.</p>
        <p className="text-sm">
          Esperado {formatarMoeda(estado.resultado.esperado)} · Contado {formatarMoeda(estado.resultado.contado)}
        </p>
        <p className={d === 0 ? "text-sm text-success" : "text-sm font-medium text-warning"}>
          {d === 0 ? "Sem diferença." : d > 0 ? `Sobra de ${formatarMoeda(d)}.` : `Falta de ${formatarMoeda(-d)}.`}
        </p>
      </div>
    );
  }
  return (
    <form action={acao} className="max-w-sm space-y-4" noValidate>
      <CampoTexto
        id="contado"
        rotulo="Dinheiro contado na gaveta (R$)"
        obrigatorio
        inputMode="decimal"
        defaultValue={estado.valores?.contado}
        erro={estado.campos?.contado}
        ajuda={`O sistema espera ${formatarMoeda(esperado)} em dinheiro.`}
        onChange={() => setConfirmar(false)}
      />
      <MensagemFormulario estado={estado.erro ? estado : undefined} />
      {!confirmar ? (
        <Button type="button" onClick={() => setConfirmar(true)}>
          Fechar caixa
        </Button>
      ) : (
        <div className="space-y-2 rounded-xl border border-warning/20 bg-warning-bg px-4 py-3 text-sm">
          <p>Depois de fechado, o caixa não reabre. Confirma?</p>
          <div className="flex gap-2">
            <BotaoEnviar size="sm">Confirmar fechamento</BotaoEnviar>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmar(false)}>
              Voltar
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
