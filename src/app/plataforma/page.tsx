import { Suspense } from "react";
import { LogOut, ShieldCheck } from "lucide-react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { exigirSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { sair } from "@/app/(auth)/actions";
import { FormCriarLoja, TabelaLojas, type TenantLinha } from "./componentes";

// Área da equipe Kynovia: criar lojas e convidar o dono (onboarding assistido).
export default function PaginaPlataforma() {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-page">
      <header className="flex items-center justify-between bg-navy px-8 py-3 text-sidebar-foreground">
        <span className="flex items-center gap-2 font-heading font-semibold">
          <ShieldCheck className="size-5" aria-hidden />
          Kynovia · Plataforma
        </span>
        <form action={sair}>
          <button type="submit" className="flex items-center gap-2 text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground">
            <LogOut className="size-4" aria-hidden />
            Sair
          </button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-5xl space-y-6 px-8 py-6">
        <div>
          <h1 className="text-2xl">Lojas</h1>
          <p className="text-sm text-muted-foreground">Crie a loja e convide o dono. A configuração continua com ele.</p>
        </div>
        <Suspense fallback={<EstadoCarregando linhas={3} />}>
          <Conteudo />
        </Suspense>
      </main>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirSessao();
  if (!sessao.adminKynovia) {
    return <SemPermissao descricao="Área restrita à equipe Kynovia." />;
  }

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_listar_tenants");
  if (error) return <EstadoErro titulo="Não foi possível carregar as lojas." />;

  return (
    <>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">Nova loja</CardTitle>
          <CardDescription>O dono recebe um convite que vale por 7 dias e precisa entrar com o mesmo e-mail.</CardDescription>
        </CardHeader>
        <CardContent>
          <FormCriarLoja />
        </CardContent>
      </Card>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">Lojas criadas</CardTitle>
        </CardHeader>
        <CardContent>
          <TabelaLojas tenants={(data ?? []) as TenantLinha[]} />
        </CardContent>
      </Card>
    </>
  );
}
