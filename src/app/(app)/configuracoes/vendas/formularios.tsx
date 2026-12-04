"use client";

import { useActionState } from "react";
import { BotaoEnviar, CampoTexto, MensagemFormulario, type EstadoFormulario } from "@/components/formulario";
import { configurarPdv, definirPin } from "@/app/(app)/pdv/actions";

export function FormularioConfiguracao({ limite, prazo, formas }: { limite: number; prazo: number; formas: { id: string; nome: string; taxa: number; tipo: string }[] }) {
  const [estado, acao] = useActionState(configurarPdv, {} as EstadoFormulario);
  const erros = estado.campos ?? {};
  return (
    <form action={acao} className="space-y-5" noValidate>
      <div className="max-w-xs">
        <CampoTexto
          id="limite_desconto"
          rotulo="Desconto máximo do caixa (%)"
          obrigatorio
          inputMode="decimal"
          defaultValue={String(limite).replace(".", ",")}
          erro={erros.limite_desconto}
          ajuda="Acima disso, dono ou gerente libera com o PIN."
        />
      </div>
      <div className="max-w-xs">
        <CampoTexto
          id="prazo_troca"
          rotulo="Prazo de troca (dias)"
          obrigatorio
          inputMode="numeric"
          defaultValue={String(prazo)}
          erro={erros.prazo_troca}
          ajuda="Contado a partir da venda. Depois disso, a troca pede o PIN."
        />
      </div>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Taxa da maquininha (%)</legend>
        <p className="text-xs text-muted-foreground">
          O percentual que a operadora desconta de cada venda. Ex.: venda de R$ 100 no crédito com taxa de 3% deixa R$ 97 na conta; os R$ 3
          entram como despesa no DRE. Dinheiro e fiado não têm taxa. Se a sua maquininha não cobra Pix, deixe 0.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {formas
            .filter((f) => !["dinheiro", "fiado", "credito_loja"].includes(f.tipo))
            .map((f) => (
              <CampoTexto
                key={f.id}
                id={`taxa:${f.id}`}
                rotulo={f.nome}
                inputMode="decimal"
                defaultValue={String(f.taxa).replace(".", ",")}
                erro={erros[`taxa:${f.id}`]}
              />
            ))}
        </div>
      </fieldset>
      <MensagemFormulario estado={estado.campos ? undefined : estado} />
      <BotaoEnviar>Salvar configuração</BotaoEnviar>
    </form>
  );
}

export function FormularioPin({ temPin }: { temPin: boolean }) {
  const [estado, acao] = useActionState(definirPin, {} as EstadoFormulario);
  return (
    <form action={acao} className="max-w-xs space-y-4" noValidate>
      <CampoTexto
        id="pin"
        rotulo={temPin ? "Novo PIN" : "PIN"}
        obrigatorio
        type="password"
        inputMode="numeric"
        autoComplete="new-password"
        maxLength={6}
        erro={estado.campos?.pin}
        ajuda="De 4 a 6 números. Não use datas fáceis."
      />
      <CampoTexto
        id="confirmacao"
        rotulo="Repita o PIN"
        obrigatorio
        type="password"
        inputMode="numeric"
        autoComplete="new-password"
        maxLength={6}
        erro={estado.campos?.confirmacao}
      />
      <MensagemFormulario estado={estado.campos ? undefined : estado} />
      <BotaoEnviar>{temPin ? "Trocar PIN" : "Salvar PIN"}</BotaoEnviar>
    </form>
  );
}
