import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { exigirLoja } from "@/lib/sessao";
import { carregarMarcas } from "../dados";
import { FormularioProduto } from "../formulario-produto";

export default function PaginaNovoProduto() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl">Novo produto</h1>
        <p className="text-sm text-muted-foreground">Cadastre o produto e cada volume que a loja vende.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={6} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") {
    return <SemPermissao descricao="Só dono e gerente cadastram produtos." link={{ href: "/produtos", texto: "Ver produtos" }} />;
  }
  const { marcas, erro } = await carregarMarcas();
  if (erro) return <EstadoErro titulo="Não foi possível carregar as marcas." />;

  // O id nasce aqui para a foto já ir para a pasta do produto antes de salvar.
  return (
    <FormularioProduto
      tenantId={sessao.tenantId}
      fotoUrl={null}
      marcas={marcas.filter((m) => m.ativo).map((m) => m.nome)}
      produto={{
        id: crypto.randomUUID(),
        novo: true,
        marca: "",
        nome: "",
        tipo: "perfume",
        concentracao: "",
        genero: "",
        descricao: "",
        foto_path: "",
        ativo: true,
        variacoes: [
          { chave: "nova-1", volume: "", unidade: "ml", ean: "", codigo: "", preco_venda: "", custo: "", ativo: true },
        ],
      }}
    />
  );
}
