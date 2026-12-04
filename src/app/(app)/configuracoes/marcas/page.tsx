import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Card, CardContent } from "@/components/ui/card";
import { exigirLoja } from "@/lib/sessao";
import { ListaMarcas } from "../../produtos/componentes";
import { carregarMarcas } from "../../produtos/dados";

// Configurações › Marcas: corrigir a escrita. Novas marcas entram pelo cadastro do produto ou pela planilha.
export default function PaginaMarcas() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl">Marcas</h1>
        <p className="text-sm text-muted-foreground">Novas marcas entram pelo cadastro do produto ou pela planilha. Aqui você corrige a escrita.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa")
    return <SemPermissao descricao="As marcas são de dono e gerente." link={{ href: "/inicio", texto: "Voltar para o início" }} />;
  const { marcas, erro } = await carregarMarcas();
  if (erro) return <EstadoErro titulo="Não foi possível carregar as marcas." />;
  return (
    <Card className="shadow-card">
      <CardContent>
        <ListaMarcas marcas={marcas.map((m) => ({ id: m.id, nome: m.nome }))} />
      </CardContent>
    </Card>
  );
}
