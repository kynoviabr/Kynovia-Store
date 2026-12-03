import { Suspense } from "react";
import { CartaoCentral } from "@/components/cartao-central";
import { EstadoCarregando } from "@/components/estados";
import { exigirSessao } from "@/lib/sessao";
import { AceitarPorToken } from "./aceitar";

// Link do e-mail de convite. O proxy manda para o login quem não entrou e
// traz de volta para cá depois.
export default function PaginaConvite({ params }: PageProps<"/convite/[token]">) {
  return (
    <CartaoCentral titulo="Convite para a equipe">
      <Suspense fallback={<EstadoCarregando linhas={1} />}>
        <Conteudo params={params} />
      </Suspense>
    </CartaoCentral>
  );
}

async function Conteudo({ params }: { params: PageProps<"/convite/[token]">["params"] }) {
  const { token } = await params;
  const sessao = await exigirSessao();
  return <AceitarPorToken token={token} email={sessao.email} />;
}
