import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { CartaoCentral } from "@/components/cartao-central";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { exigirSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { BotaoEnviar } from "@/components/formulario";
import { atualizarSessao, sair } from "@/app/(auth)/actions";
import { ListaConvites } from "./lista";

// Quem entrou sem convite (ou foi removido) fica aqui até ser convidado.
export default function PaginaAguardandoConvite() {
  return (
    <CartaoCentral
      titulo="Aguardando convite"
      descricao="Só entra na loja quem foi convidado pelo dono."
    >
      <Suspense fallback={<EstadoCarregando linhas={2} />}>
        <Conteudo />
      </Suspense>
      <form action={sair} className="mt-6">
        <Button type="submit" variant="ghost" className="w-full">
          <LogOut aria-hidden />
          Sair
        </Button>
      </form>
    </CartaoCentral>
  );
}

async function Conteudo() {
  const sessao = await exigirSessao();
  const supabase = await criarClienteServidor();

  // Confere no banco, não só no token: quem foi removido ainda pode ter um token antigo.
  const { data: vinculo } = await supabase
    .from("usuarios_loja")
    .select("id")
    .eq("usuario_id", sessao.usuarioId)
    .eq("estado", "ativo")
    .maybeSingle();
  if (vinculo && sessao.tenantId) redirect("/");
  if (vinculo) {
    // Vínculo ativo, mas o token ainda é de antes do aceite: renova a sessão.
    return (
      <form action={atualizarSessao} className="space-y-3">
        <p className="text-sm text-muted-foreground">Seu acesso já foi liberado. Falta só atualizar a sessão.</p>
        <BotaoEnviar className="w-full">Continuar para a loja</BotaoEnviar>
      </form>
    );
  }

  const { data: convites, error } = await supabase.rpc("meus_convites");
  if (error) return <EstadoErro titulo="Não foi possível buscar seus convites." />;

  if (!convites?.length) {
    return (
      <EstadoVazio
        titulo="Nenhum convite para este e-mail"
        descricao={`Peça ao dono da loja para convidar ${sessao.email}. Quando o convite chegar, ele aparece aqui.`}
      />
    );
  }
  return <ListaConvites convites={convites} />;
}
