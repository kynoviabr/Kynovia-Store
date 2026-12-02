import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { exigirLoja } from "@/lib/sessao";
import { carregarLocais } from "../../dados";
import { ImportadorContagem } from "./importador";

export default function PaginaImportarContagem() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl">Contagem inicial por planilha</h1>
        <p className="text-sm text-muted-foreground">Para começar a usar o estoque com o que a loja já tem.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={3} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") {
    return <SemPermissao descricao="Só dono e gerente importam a contagem." link={{ href: "/estoque", texto: "Ver estoque" }} />;
  }
  const { locais, erro } = await carregarLocais();
  if (erro) return <EstadoErro titulo="Não foi possível carregar os locais." />;
  return <ImportadorContagem locais={locais.filter((l) => l.ativo)} />;
}
