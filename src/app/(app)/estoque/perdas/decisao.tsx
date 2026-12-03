"use client";

import { useActionState } from "react";
import { Check, X } from "lucide-react";
import { BotaoEnviar, Campo, MensagemFormulario, useDialogoComAcao, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { decidirPerda } from "../actions";

export function DecisaoPerda({ id, descricao }: { id: string; descricao: string }) {
  const [estadoAprovar, aprovar] = useActionState(decidirPerda, {} as EstadoFormulario);
  const [estadoRecusar, recusar] = useActionState(decidirPerda, {} as EstadoFormulario);
  const dialogo = useDialogoComAcao(estadoRecusar);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-end gap-2">
        <form action={aprovar}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="decisao" value="aprovar" />
          <BotaoEnviar size="sm" aria-label={`Aprovar perda de ${descricao}`}>
            <Check aria-hidden />
            Aprovar
          </BotaoEnviar>
        </form>
        <Dialog {...dialogo}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline" aria-label={`Recusar perda de ${descricao}`}>
              <X aria-hidden />
              Recusar
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="font-heading">Recusar perda</DialogTitle>
              <DialogDescription>{descricao}. O estoque não muda, e quem registrou vê o motivo.</DialogDescription>
            </DialogHeader>
            <form action={recusar} className="space-y-4" noValidate>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="decisao" value="recusar" />
              <Campo id={`motivo-${id}`} rotulo="Motivo da recusa" obrigatorio erro={estadoRecusar.campos?.motivo}>
                <Textarea id={`motivo-${id}`} name="motivo" maxLength={300} defaultValue={estadoRecusar.valores?.motivo} />
              </Campo>
              <MensagemFormulario estado={estadoRecusar.campos ? undefined : estadoRecusar} />
              <BotaoEnviar className="w-full">Recusar perda</BotaoEnviar>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      {estadoAprovar.erro && (
        <div className="text-left">
          <MensagemFormulario estado={estadoAprovar} />
        </div>
      )}
    </div>
  );
}
