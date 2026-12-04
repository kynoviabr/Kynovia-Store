import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Card, CardContent } from "@/components/ui/card";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { EditarEmailLoja } from "../formularios-loja";

// Configurações › E-mail: como a loja aparece nos e-mails de recibo e para onde vão as respostas. Só o dono.
export default function PaginaEmailLoja() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl">E-mail da loja</h1>
        <p className="text-sm text-muted-foreground">Como a loja aparece nos e-mails de recibo e convite, e para onde vão as respostas dos clientes.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={3} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono")
    return <SemPermissao descricao="Só o dono altera o e-mail da loja." link={{ href: "/inicio", texto: "Voltar para o início" }} />;
  const supabase = await criarClienteServidor();
  const { data: loja, error } = await supabase.from("lojas").select("nome, remetente_nome, email_resposta").maybeSingle();
  if (error || !loja) return <EstadoErro titulo="Não foi possível carregar o e-mail da loja." />;
  return (
    <Card className="shadow-card">
      <CardContent>
        <EditarEmailLoja remetente={loja.remetente_nome ?? loja.nome} resposta={loja.email_resposta ?? sessao.email} />
      </CardContent>
    </Card>
  );
}
