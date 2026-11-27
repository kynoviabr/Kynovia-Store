"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { AlertCircle, Inbox, Lock, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

// Estados obrigatórios de toda tela: carregando, vazio, erro e sem permissão.
// Estado nunca fica só na cor: sempre há ícone e texto.

export function EstadoCarregando({ linhas = 4 }: { linhas?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Carregando">
      <Skeleton className="h-6 w-1/3" />
      {Array.from({ length: linhas }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-full" />
        </div>
      ))}
    </div>
  );
}

export function EstadoVazio({ titulo, descricao, acao }: { titulo: string; descricao?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center">
      <Inbox className="size-6 text-texto-suave" aria-hidden />
      <p className="font-medium">{titulo}</p>
      {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
      {acao && <div className="mt-2">{acao}</div>}
    </div>
  );
}

export function EstadoErro({
  titulo = "Não foi possível carregar.",
  descricao = "Verifique a conexão e tente de novo.",
}: {
  titulo?: string;
  descricao?: string;
}) {
  const router = useRouter();
  const [carregando, iniciar] = useTransition();
  return (
    <div role="alert" className="flex flex-col items-center gap-2 rounded-lg border border-destructive/30 bg-danger-bg px-6 py-8 text-center">
      <AlertCircle className="size-6 text-destructive" aria-hidden />
      <p className="font-medium text-destructive">{titulo}</p>
      <p className="text-sm text-muted-foreground">{descricao}</p>
      <Button
        variant="outline"
        className="mt-2"
        disabled={carregando}
        onClick={() => iniciar(() => router.refresh())}
      >
        <RotateCw aria-hidden className={carregando ? "animate-spin" : undefined} />
        Tentar de novo
      </Button>
    </div>
  );
}

export function SemPermissao({
  descricao = "Seu papel não permite acessar esta área.",
  link = { href: "/", texto: "Voltar para o início" },
}: {
  descricao?: string;
  link?: { href: string; texto: string };
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border px-6 py-10 text-center">
      <Lock className="size-6 text-texto-suave" aria-hidden />
      <p className="font-medium">Sem permissão</p>
      <p className="text-sm text-muted-foreground">{descricao}</p>
      <Button asChild variant="outline" className="mt-2">
        <Link href={link.href}>{link.texto}</Link>
      </Button>
    </div>
  );
}
