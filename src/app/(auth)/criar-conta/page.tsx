import Link from "next/link";
import { Suspense } from "react";
import { CartaoCentral } from "@/components/cartao-central";
import { EstadoCarregando } from "@/components/estados";
import { BotaoGoogle } from "../botao-google";
import { FormCriarConta } from "../formularios";

export default function PaginaCriarConta({ searchParams }: PageProps<"/criar-conta">) {
  return (
    <CartaoCentral titulo="Criar conta" descricao="Só entra na loja quem foi convidado. Use o e-mail do convite.">
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </CartaoCentral>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/criar-conta">["searchParams"] }) {
  const params = await searchParams;
  const proximo = typeof params.proximo === "string" ? params.proximo : "/";
  return (
    <div className="space-y-5">
      <BotaoGoogle proximo={proximo} />
      <FormCriarConta proximo={proximo} />
      <p className="text-center text-sm text-muted-foreground">
        Já tem conta?{" "}
        <Link href={`/entrar?proximo=${encodeURIComponent(proximo)}`} className="text-primary hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
