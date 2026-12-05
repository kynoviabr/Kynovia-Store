"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { BotaoEnviar } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { sair } from "@/app/(auth)/actions";
import { pedirNovoConvite, type ResultadoConvite } from "./actions";

const TEXTOS: Record<NonNullable<ResultadoConvite["motivo"]>, string> = {
  invalido: "Este link de convite não é válido. Confira se copiou o endereço inteiro.",
  cancelado: "Este convite foi substituído por um mais novo ou cancelado. Use o link do e-mail mais recente.",
  ja_aceito: "Este convite já foi aceito.",
  expirado: "Este convite venceu. Convites valem por 7 dias.",
  email_diferente: "Este convite foi enviado para outro e-mail.",
  ja_vinculado: "Sua conta já faz parte de uma loja.",
  loja_nao_criada: "A loja ainda não foi criada pelo dono. Tente de novo mais tarde.",
  sem_sessao: "Entre na sua conta para aceitar o convite.",
  erro: "Não foi possível aceitar o convite agora. Tente de novo.",
};

// Mensagem clara para cada motivo de recusa, com a próxima ação possível.
export function ProblemaConvite({
  resultado,
  token,
  conviteId,
}: {
  resultado: ResultadoConvite;
  token?: string;
  conviteId?: string;
}) {
  const motivo = resultado.motivo ?? "erro";
  return (
    <div className="space-y-3">
      <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-destructive">
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          {TEXTOS[motivo]}
          {motivo === "email_diferente" && resultado.emailConvite && (
            <> Entre com <strong>{resultado.emailConvite}</strong> para aceitar.</>
          )}
        </span>
      </p>
      {motivo === "expirado" && <PedirNovo token={token} conviteId={conviteId} />}
      {motivo === "email_diferente" && (
        <form action={sair}>
          <Button type="submit" variant="outline" className="w-full">
            Sair e entrar com outro e-mail
          </Button>
        </form>
      )}
    </div>
  );
}

export function PedirNovo({ token, conviteId }: { token?: string; conviteId?: string }) {
  const [estado, acao] = useActionState(pedirNovoConvite, {} as ResultadoConvite);
  if (estado.pedidoEnviado) {
    return (
      <p role="status" className="flex items-start gap-2 rounded-xl border border-success/20 bg-success-bg px-4 py-3 text-sm text-success">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
        Pedido enviado. O dono da loja vai ver seu pedido e mandar um novo convite.
      </p>
    );
  }
  return (
    <form action={acao}>
      {token && <input type="hidden" name="token" value={token} />}
      {conviteId && <input type="hidden" name="convite_id" value={conviteId} />}
      <BotaoEnviar variant="outline" className="w-full">
        <Clock aria-hidden />
        Pedir novo convite
      </BotaoEnviar>
      {estado.pedidoEnviado === false && (
        <p className="mt-2 text-xs text-destructive">Não foi possível enviar o pedido. Tente de novo.</p>
      )}
    </form>
  );
}
