"use client";

import Link from "next/link";
import { useActionState } from "react";
import { BotaoEnviar, CampoTexto, MensagemFormulario, type EstadoFormulario } from "@/components/formulario";
import { criarConta, entrar, recuperarSenha, redefinirSenha } from "./actions";

const inicial: EstadoFormulario = {};

export function FormEntrar({ proximo }: { proximo: string }) {
  const [estado, acao] = useActionState(entrar, inicial);
  return (
    <form action={acao} className="space-y-4" noValidate>
      <input type="hidden" name="proximo" value={proximo} />
      <MensagemFormulario estado={estado} />
      <CampoTexto
        id="email"
        rotulo="E-mail"
        type="email"
        autoComplete="email"
        obrigatorio
        defaultValue={estado.valores?.email}
        erro={estado.campos?.email}
      />
      <CampoTexto
        id="senha"
        rotulo="Senha"
        type="password"
        autoComplete="current-password"
        obrigatorio
        erro={estado.campos?.senha}
      />
      <div className="flex justify-end">
        <Link href="/recuperar-senha" className="text-sm text-primary hover:underline">
          Esqueci a senha
        </Link>
      </div>
      <BotaoEnviar className="w-full">Entrar</BotaoEnviar>
    </form>
  );
}

export function FormCriarConta({ proximo }: { proximo: string }) {
  const [estado, acao] = useActionState(criarConta, inicial);
  if (estado.sucesso) return <MensagemFormulario estado={estado} fixo />;
  return (
    <form action={acao} className="space-y-4" noValidate>
      <input type="hidden" name="proximo" value={proximo} />
      <MensagemFormulario estado={estado} />
      <CampoTexto id="nome" rotulo="Seu nome" autoComplete="name" obrigatorio defaultValue={estado.valores?.nome} erro={estado.campos?.nome} />
      <CampoTexto
        id="email"
        rotulo="E-mail"
        type="email"
        autoComplete="email"
        obrigatorio
        defaultValue={estado.valores?.email}
        erro={estado.campos?.email}
        ajuda="Use o mesmo e-mail que recebeu o convite."
      />
      <CampoTexto
        id="senha"
        rotulo="Senha"
        type="password"
        autoComplete="new-password"
        obrigatorio
        erro={estado.campos?.senha}
        ajuda="Pelo menos 8 caracteres, com letras e números."
      />
      <CampoTexto id="confirmacao" rotulo="Repita a senha" type="password" autoComplete="new-password" obrigatorio erro={estado.campos?.confirmacao} />
      <BotaoEnviar className="w-full">Criar conta</BotaoEnviar>
    </form>
  );
}

export function FormRecuperarSenha() {
  const [estado, acao] = useActionState(recuperarSenha, inicial);
  if (estado.sucesso) return <MensagemFormulario estado={estado} fixo />;
  return (
    <form action={acao} className="space-y-4" noValidate>
      <MensagemFormulario estado={estado} />
      <CampoTexto id="email" rotulo="E-mail" type="email" autoComplete="email" obrigatorio defaultValue={estado.valores?.email} erro={estado.campos?.email} />
      <BotaoEnviar className="w-full">Enviar link</BotaoEnviar>
    </form>
  );
}

export function FormRedefinirSenha() {
  const [estado, acao] = useActionState(redefinirSenha, inicial);
  return (
    <form action={acao} className="space-y-4" noValidate>
      <MensagemFormulario estado={estado} />
      <CampoTexto
        id="senha"
        rotulo="Nova senha"
        type="password"
        autoComplete="new-password"
        obrigatorio
        erro={estado.campos?.senha}
        ajuda="Pelo menos 8 caracteres, com letras e números."
      />
      <CampoTexto id="confirmacao" rotulo="Repita a nova senha" type="password" autoComplete="new-password" obrigatorio erro={estado.campos?.confirmacao} />
      <BotaoEnviar className="w-full">Salvar nova senha</BotaoEnviar>
    </form>
  );
}
