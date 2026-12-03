"use client";

import { useActionState } from "react";
import { BotaoEnviar } from "@/components/formulario";
import { aceitarPorToken, type ResultadoConvite } from "../actions";
import { ProblemaConvite } from "../mensagens";

export function AceitarPorToken({ token, email }: { token: string; email: string }) {
  const [resultado, acao] = useActionState(aceitarPorToken, {} as ResultadoConvite);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Você está entrando como <strong className="text-foreground">{email}</strong>. O convite só vale para o e-mail
        que o recebeu.
      </p>
      {resultado.motivo ? (
        <ProblemaConvite resultado={resultado} token={token} />
      ) : (
        <form action={acao}>
          <input type="hidden" name="token" value={token} />
          <BotaoEnviar className="w-full">Aceitar convite</BotaoEnviar>
        </form>
      )}
    </div>
  );
}
