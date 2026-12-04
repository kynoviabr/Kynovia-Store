import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Card, CardContent } from "@/components/ui/card";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { ListaCategorias } from "../../despesas/componentes";

// Configurações › Categorias de despesa. O grupo decide onde a categoria aparece no DRE.
export default function PaginaCategorias() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl">Categorias de despesa</h1>
        <p className="text-sm text-muted-foreground">O grupo decide onde a categoria aparece no DRE. Desligue as que a loja não usa.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa")
    return <SemPermissao descricao="As categorias de despesa são de dono e gerente." link={{ href: "/inicio", texto: "Voltar para o início" }} />;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("categorias_despesa").select("id, nome, grupo, ativa").order("nome");
  if (error) return <EstadoErro titulo="Não foi possível carregar as categorias." />;
  return (
    <Card className="shadow-card">
      <CardContent>
        <ListaCategorias categorias={data ?? []} />
      </CardContent>
    </Card>
  );
}
