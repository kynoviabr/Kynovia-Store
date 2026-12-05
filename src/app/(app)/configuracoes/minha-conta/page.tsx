import { Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NOMES_PAPEL } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormularioPin } from "../vendas/formularios";

// Configurações › Minha conta: o PIN de liberação é de cada pessoa (dono e gerente).
export default function PaginaMinhaConta() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl">Minha conta</h1>
        <p className="text-sm text-muted-foreground">O que é só seu, e não da loja.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={3} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa")
    return <SemPermissao descricao="O PIN de liberação é de dono e gerente." link={{ href: "/inicio", texto: "Voltar para o início" }} />;
  const supabase = await criarClienteServidor();
  const { data: temPin, error } = await supabase.rpc("tenho_pin");
  if (error) return <EstadoErro titulo="Não foi possível carregar sua conta." />;
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {sessao.email} · {NOMES_PAPEL[sessao.papel]}
      </p>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">PIN de liberação</CardTitle>
          <CardDescription>
            Você digita o PIN no PDV para liberar um desconto acima do limite, um fiado para cliente com conta vencida ou uma troca fora do prazo,
            sem trocar de login.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {temPin && (
            <p className="flex items-center gap-2 text-sm text-success">
              <CheckCircle2 className="size-4" aria-hidden />
              Você já tem um PIN.
            </p>
          )}
          <FormularioPin temPin={Boolean(temPin)} />
        </CardContent>
      </Card>
    </>
  );
}
