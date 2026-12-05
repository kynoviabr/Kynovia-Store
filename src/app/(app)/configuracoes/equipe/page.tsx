import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormConvidar, TabelaConvites, TabelaEquipe } from "@/app/(app)/equipe/componentes";

export default function PaginaEquipe() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-2xl">Equipe</h1>
        <p className="text-sm text-muted-foreground">Convide pessoas, troque papéis e remova acessos.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={3} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") {
    return <SemPermissao descricao="Só o dono convida, troca papéis e remove pessoas." link={{ href: "/configuracoes", texto: "Voltar para Configurações" }} />;
  }

  const supabase = await criarClienteServidor();
  const [membros, convites] = await Promise.all([
    supabase.from("usuarios_loja").select("id, usuario_id, email, nome, papel").eq("estado", "ativo").order("criado_em"),
    supabase
      .from("convites_loja")
      .select("id, email, papel, estado, expira_em, novo_pedido_em")
      .in("estado", ["pendente", "expirado"])
      .order("criado_em", { ascending: false }),
  ]);
  if (membros.error || convites.error) return <EstadoErro titulo="Não foi possível carregar a equipe." />;

  return (
    <>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">Convidar pessoa</CardTitle>
          <CardDescription>O convite vale por 7 dias e só é aceito com o mesmo e-mail.</CardDescription>
        </CardHeader>
        <CardContent>
          <FormConvidar />
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">Convites</CardTitle>
          <CardDescription>Reenviar gera um link novo e invalida o anterior.</CardDescription>
        </CardHeader>
        <CardContent>
          <TabelaConvites
            convites={(convites.data ?? []).map((c) => ({
              id: c.id!,
              email: c.email!,
              papel: c.papel!,
              estado: c.estado!,
              expira_em: c.expira_em!,
              novo_pedido_em: c.novo_pedido_em,
            }))}
          />
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">Pessoas na equipe</CardTitle>
          <CardDescription>A troca de papel e a remoção valem no próximo acesso da pessoa.</CardDescription>
        </CardHeader>
        <CardContent>
          <TabelaEquipe membros={membros.data ?? []} usuarioAtual={sessao.usuarioId} />
        </CardContent>
      </Card>
    </>
  );
}
