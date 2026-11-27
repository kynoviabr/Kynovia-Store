import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, Clock } from "lucide-react";
import { EstadoCarregando, EstadoErro } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Início provisório. O painel do dono chega com o M8.
export default function PaginaInicio() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={2} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data: loja, error } = await supabase.from("lojas").select("nome, estado").maybeSingle();
  if (error || !loja) return <EstadoErro titulo="Não foi possível carregar a loja." />;

  const ativa = loja.estado === "ativo";
  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl">{loja.nome}</h1>
          <p className="text-sm text-muted-foreground">Bem-vindo à Kynovia Store.</p>
        </div>
        {sessao.papel === "dono" && !ativa && (
          <Button asChild size="lg">
            <Link href="/onboarding">Continuar configuração</Link>
          </Button>
        )}
      </header>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">Situação da loja</CardTitle>
        </CardHeader>
        <CardContent>
          {ativa ? (
            <Badge variant="outline" className="gap-1 border-success/40 bg-success-bg text-success">
              <CheckCircle2 className="size-3" aria-hidden />
              Loja ativa
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1 border-warning/40 bg-warning-bg text-warning">
              <Clock className="size-3" aria-hidden />
              Em configuração
            </Badge>
          )}
        </CardContent>
      </Card>
    </>
  );
}
