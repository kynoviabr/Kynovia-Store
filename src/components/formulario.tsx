"use client";

import { useFormStatus } from "react-dom";
import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Resultado padrão das Server Actions de formulário.
export type EstadoFormulario = {
  erro?: string;
  sucesso?: string;
  campos?: Record<string, string>;
  valores?: Record<string, string>;
};

// Rótulo visível, obrigatório marcado e erro logo abaixo do campo.
export function Campo({
  id,
  rotulo,
  obrigatorio,
  erro,
  ajuda,
  children,
}: {
  id: string;
  rotulo: string;
  obrigatorio?: boolean;
  erro?: string;
  ajuda?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {rotulo}
        {obrigatorio && (
          <span className="text-destructive" aria-hidden>
            *
          </span>
        )}
        {obrigatorio && <span className="sr-only">(obrigatório)</span>}
      </Label>
      {children}
      {ajuda && !erro && (
        <p id={`${id}-ajuda`} className="text-xs text-muted-foreground">
          {ajuda}
        </p>
      )}
      {erro && (
        <p id={`${id}-erro`} className="flex items-center gap-1 text-xs text-destructive">
          <AlertCircle className="size-3.5" aria-hidden />
          {erro}
        </p>
      )}
    </div>
  );
}

export function CampoTexto({
  id,
  rotulo,
  obrigatorio,
  erro,
  ajuda,
  ...props
}: { id: string; rotulo: string; obrigatorio?: boolean; erro?: string; ajuda?: string } & ComponentProps<typeof Input>) {
  return (
    <Campo id={id} rotulo={rotulo} obrigatorio={obrigatorio} erro={erro} ajuda={ajuda}>
      <Input
        id={id}
        name={props.name ?? id}
        required={obrigatorio}
        aria-invalid={Boolean(erro) || undefined}
        aria-describedby={erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined}
        className="h-9"
        {...props}
      />
    </Campo>
  );
}

// Fica desabilitado durante o envio: proteção contra duplo envio.
export function BotaoEnviar({ children, ...props }: ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending || props.disabled} aria-disabled={pending} {...props}>
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

// Aviso rápido (toast) de sucesso, uma vez por resultado de ação.
const avisados = new WeakSet<EstadoFormulario>();
function avisarSucesso(estado?: EstadoFormulario) {
  if (!estado?.sucesso || avisados.has(estado)) return;
  avisados.add(estado);
  toast.success(estado.sucesso);
}

// Erro fica perto do formulário. Sucesso vira aviso rápido no canto da tela;
// fixo = mostra o sucesso na própria tela (quando ele substitui o formulário, como no cadastro).
export function MensagemFormulario({ estado, fixo }: { estado?: EstadoFormulario; fixo?: boolean }) {
  useEffect(() => {
    if (!fixo) avisarSucesso(estado);
  }, [estado, fixo]);
  if (estado?.erro) {
    return (
      <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-destructive">
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        {estado.erro}
      </p>
    );
  }
  if (estado?.sucesso && fixo) {
    return (
      <p role="status" className="flex items-start gap-2 rounded-xl border border-success/20 bg-success-bg px-4 py-3 text-sm text-success">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
        {estado.sucesso}
      </p>
    );
  }
  return null;
}

// Diálogo com formulário que fecha sozinho quando a ação dá certo.
// Guarda o estado de quando abriu: um sucesso novo depois disso fecha o diálogo.
export function useDialogoComAcao(estado: EstadoFormulario) {
  const [aberto, setAberto] = useState(false);
  const [base, setBase] = useState(estado);
  const concluido = estado !== base && Boolean(estado.sucesso);
  useEffect(() => {
    if (concluido) avisarSucesso(estado);
  }, [concluido, estado]);
  return {
    open: aberto && !concluido,
    onOpenChange: (abrir: boolean) => {
      setAberto(abrir);
      if (abrir) setBase(estado);
    },
  };
}
