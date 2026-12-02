import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { exigirLoja } from "@/lib/sessao";
import { carregarLocais } from "../../dados";
import { FormularioEntrada } from "./formulario-entrada";

export default function PaginaNovaEntrada() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl">Nova entrada</h1>
        <p className="text-sm text-muted-foreground">Mercadoria que chegou. A entrada soma no estoque e atualiza o custo médio.</p>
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
    return <SemPermissao descricao="Só dono e gerente registram entrada." link={{ href: "/estoque", texto: "Ver estoque" }} />;
  }
  const { locais, erro } = await carregarLocais();
  if (erro) return <EstadoErro titulo="Não foi possível carregar os locais." />;
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  // O id nasce aqui: se o envio repetir, o banco reconhece a mesma entrada.
  return <FormularioEntrada id={crypto.randomUUID()} locais={locais.filter((l) => l.ativo)} hoje={hoje} />;
}
