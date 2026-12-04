"use client";

import { useActionState } from "react";
import { BotaoEnviar, type EstadoFormulario } from "@/components/formulario";
import type { Tables } from "@/lib/supabase/database.types";
import { FormularioDadosLoja, FormularioEmailLoja } from "@/app/onboarding/etapas";
import { atualizarDadosLoja, atualizarEmailLoja } from "./actions";

const inicial: EstadoFormulario = {};

export function EditarDadosLoja({ loja }: { loja: Tables<"lojas"> }) {
  const [estado, acao] = useActionState(atualizarDadosLoja, inicial);
  return (
    <FormularioDadosLoja loja={loja} estado={estado} acao={acao}>
      <div className="border-t pt-4">
        <BotaoEnviar>Salvar</BotaoEnviar>
      </div>
    </FormularioDadosLoja>
  );
}

export function EditarEmailLoja({ remetente, resposta }: { remetente: string; resposta: string }) {
  const [estado, acao] = useActionState(atualizarEmailLoja, inicial);
  return (
    <FormularioEmailLoja remetente={remetente} resposta={resposta} estado={estado} acao={acao}>
      <div className="border-t pt-4">
        <BotaoEnviar>Salvar</BotaoEnviar>
      </div>
    </FormularioEmailLoja>
  );
}
