"use client";

import { useActionState } from "react";
import { Undo2 } from "lucide-react";
import { BotaoEnviar, Campo, MensagemFormulario, useDialogoComAcao, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cancelarEntrada } from "../../actions";

export function CancelarEntrada({ id }: { id: string }) {
  const [estado, acao] = useActionState(cancelarEntrada, {} as EstadoFormulario);
  const dialogo = useDialogoComAcao(estado);
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Undo2 aria-hidden />
          Cancelar entrada
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Cancelar entrada</DialogTitle>
          <DialogDescription>
            As unidades saem do estoque de novo. Só dá para cancelar se o local ainda tiver todas elas. O custo médio não volta ao valor anterior.
          </DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="id" value={id} />
          <Campo id="motivo" rotulo="Motivo" obrigatorio erro={estado.campos?.motivo}>
            <Textarea id="motivo" name="motivo" maxLength={300} defaultValue={estado.valores?.motivo} aria-invalid={Boolean(estado.campos?.motivo) || undefined} />
          </Campo>
          <MensagemFormulario estado={estado.campos ? undefined : estado} />
          <BotaoEnviar variant="destructive" className="w-full">
            Cancelar entrada
          </BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}
