import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle } from "lucide-react";
import { CartaoCentral } from "@/components/cartao-central";
import { EstadoCarregando } from "@/components/estados";
import { Separator } from "@/components/ui/separator";
import { BotaoGoogle } from "../botao-google";
import { FormEntrar } from "../formularios";

export default function PaginaEntrar({ searchParams }: PageProps<"/entrar">) {
  return (
    <CartaoCentral titulo="Entrar" descricao="Use sua conta Google ou seu e-mail e senha.">
      <Suspense fallback={<EstadoCarregando linhas={2} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </CartaoCentral>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/entrar">["searchParams"] }) {
  const params = await searchParams;
  const proximo = typeof params.proximo === "string" ? params.proximo : "/";
  const erro = typeof params.erro === "string" ? params.erro : null;

  return (
    <div className="space-y-5">
      {erro && (
        <p role="alert" className="flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {erro === "google" ? "Não foi possível entrar com o Google. Tente de novo." : "O link expirou ou já foi usado. Entre de novo."}
        </p>
      )}
      <BotaoGoogle proximo={proximo} />
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <Separator className="flex-1" />
        ou com e-mail
        <Separator className="flex-1" />
      </div>
      <FormEntrar proximo={proximo} />
      <p className="text-center text-sm text-muted-foreground">
        Recebeu um convite e ainda não tem conta?{" "}
        <Link href={`/criar-conta?proximo=${encodeURIComponent(proximo)}`} className="text-primary hover:underline">
          Criar conta
        </Link>
      </p>
    </div>
  );
}
