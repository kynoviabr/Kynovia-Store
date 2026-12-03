import { Suspense } from "react";
import { EstadoCarregando, SemPermissao } from "@/components/estados";
import { exigirLoja } from "@/lib/sessao";
import { FormularioKit } from "../formulario-kit";

export default function PaginaNovoKit() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl">Novo kit</h1>
        <p className="text-sm text-muted-foreground">Um item com preço próprio, formado por produtos do catálogo. Combos também entram como kit.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return <SemPermissao descricao="Só dono e gerente cadastram kits." link={{ href: "/produtos", texto: "Ver produtos" }} />;
  return (
    <FormularioKit
      podeVerCusto
      kit={{ id: crypto.randomUUID(), novo: true, nome: "", preco_venda: "", ean: "", codigo: "", ativo: true, componentes: [] }}
    />
  );
}
