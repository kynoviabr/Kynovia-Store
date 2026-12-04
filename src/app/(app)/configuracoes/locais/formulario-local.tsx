"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { BotaoEnviar, CampoTexto, MensagemFormulario, useDialogoComAcao, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { Local } from "@/lib/estoque";
import { salvarLocal } from "@/app/(app)/estoque/actions";

// Criar (sem local) ou editar um local.
export function FormularioLocal({ local }: { local?: Local }) {
  const [estado, acao] = useActionState(salvarLocal, {} as EstadoFormulario);
  const [vende, setVende] = useState(local?.vende ?? false);
  const [ativo, setAtivo] = useState(local?.ativo ?? true);
  const dialogo = useDialogoComAcao(estado);
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        {local ? (
          <Button size="sm" variant="outline" aria-label={`Editar ${local.nome}`}>
            Editar
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden />
            Novo local
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">{local ? "Editar local" : "Novo local"}</DialogTitle>
          <DialogDescription>Exemplos: Depósito, Casa do dono. Só um local vende por vez.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          {local && <input type="hidden" name="id" value={local.id} />}
          {local && <input type="hidden" name="editando" value="1" />}
          <CampoTexto id="nome" rotulo="Nome" obrigatorio maxLength={40} defaultValue={estado.valores?.nome ?? local?.nome} erro={estado.campos?.nome} />
          <div className="flex items-start gap-2">
            <Checkbox id="vende" name="vende" checked={vende} onCheckedChange={(v) => setVende(v === true)} disabled={!ativo} />
            <Label htmlFor="vende" className="block font-normal">
              <span className="block font-medium">Este local vende</span>
              <span className="block text-muted-foreground">O caixa baixa daqui. Marcar este tira a marca do local atual.</span>
            </Label>
          </div>
          {local && !local.padrao && (
            <div className="flex items-start gap-2">
              <Checkbox id="ativo" name="ativo" checked={ativo} onCheckedChange={(v) => { setAtivo(v === true); if (v !== true) setVende(false); }} />
              <Label htmlFor="ativo" className="block font-normal">
                <span className="block font-medium">Ativo</span>
                <span className="block text-muted-foreground">Só dá para inativar com o saldo zerado.</span>
              </Label>
            </div>
          )}
          {local?.padrao && <input type="hidden" name="ativo" value="on" />}
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Salvar</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}
