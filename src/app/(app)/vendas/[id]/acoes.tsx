"use client";

import { useActionState, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Ban, Gift, Printer } from "lucide-react";
import { BotaoEnviar, Campo, MensagemFormulario, useDialogoComAcao, type EstadoFormulario } from "@/components/formulario";
import { Recibo, type DadosRecibo } from "@/components/recibo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cancelarVenda } from "../../pdv/actions";

export function Reimprimir({ recibo, qrTroca }: { recibo: DadosRecibo; qrTroca?: string | null }) {
  const [imprimir, setImprimir] = useState<"venda" | "troca" | null>(null);
  useEffect(() => {
    if (!imprimir) return;
    const t = setTimeout(() => {
      window.print();
      setImprimir(null);
    }, 50);
    return () => clearTimeout(t);
  }, [imprimir]);
  return (
    <>
      <Button variant="outline" onClick={() => setImprimir("venda")}>
        <Printer aria-hidden />
        Imprimir recibo
      </Button>
      {recibo.itens.some((i) => i.presente) && (
        <Button variant="outline" onClick={() => setImprimir("troca")}>
          <Gift aria-hidden />
          Recibo de troca
        </Button>
      )}
      {imprimir &&
        createPortal(<Recibo dados={imprimir === "troca" ? { ...recibo, qr: qrTroca } : recibo} troca={imprimir === "troca"} />, document.body)}
    </>
  );
}

export function CancelarVenda({ id, numero }: { id: string; numero: string }) {
  const [estado, acao] = useActionState(cancelarVenda, {} as EstadoFormulario);
  const dialogo = useDialogoComAcao(estado);
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Ban aria-hidden />
          Cancelar venda
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Cancelar a venda {numero}</DialogTitle>
          <DialogDescription>
            O estoque volta e os pagamentos saem do caixa aberto. Se o cliente pagou em dinheiro, devolva o valor da gaveta.
          </DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="id" value={id} />
          <Campo id="motivo" rotulo="Motivo" obrigatorio erro={estado.campos?.motivo}>
            <Textarea id="motivo" name="motivo" maxLength={300} defaultValue={estado.valores?.motivo} />
          </Campo>
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar variant="destructive" className="w-full">
            Cancelar venda
          </BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}
