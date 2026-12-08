import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { EditarDadosLoja } from "../formularios-loja";
import { CoresApp } from "./cores";

// Configurações › Dados da loja: o que aparece no recibo e no cadastro. Só o dono.
export default function PaginaDadosLoja() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl">Dados da loja</h1>
        <p className="text-sm text-muted-foreground">Nome, documento, telefone, endereço, logo e cores. Aparecem no recibo, no recibo digital e no app do gestor.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={6} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono")
    return <SemPermissao descricao="Só o dono altera os dados da loja." link={{ href: "/inicio", texto: "Voltar para o início" }} />;
  const supabase = await criarClienteServidor();
  const { data: loja, error } = await supabase.from("lojas").select("*").maybeSingle();
  if (error || !loja) return <EstadoErro titulo="Não foi possível carregar os dados da loja." />;
  return (
    <>
      <Card className="shadow-card">
        <CardContent>
          <EditarDadosLoja loja={loja} />
        </CardContent>
      </Card>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Cores da loja</CardTitle>
          <CardDescription>O sistema e o app do gestor usam o logo e as cores da loja. Sem cores salvas, fica o visual da Kynovia.</CardDescription>
        </CardHeader>
        <CardContent>
          <CoresApp nome={loja.nome} logoPath={loja.logo_path} cor={loja.cor_marca} destaque={loja.cor_destaque} />
        </CardContent>
      </Card>
    </>
  );
}
