import { Suspense } from "react";
import { EstadoCarregando, EstadoErro } from "@/components/estados";
import { exigirLoja } from "@/lib/sessao";
import { carregarLocais } from "../../dados";
import { FormularioPerda } from "./formulario-perda";

export default function PaginaNovaPerda() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl">Registrar perda</h1>
        <p className="text-sm text-muted-foreground">Produto que estragou, quebrou, venceu ou sumiu.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  const { locais, erro } = await carregarLocais();
  if (erro) return <EstadoErro titulo="Não foi possível carregar os locais." />;
  // O id nasce aqui para a foto já ir para a pasta da perda antes de registrar.
  return (
    <FormularioPerda
      id={crypto.randomUUID()}
      tenantId={sessao.tenantId}
      locais={locais.filter((l) => l.ativo)}
      podeEscolherLocal={sessao.papel !== "caixa"}
    />
  );
}
