import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CartaoCentral } from "@/components/cartao-central";
import { EstadoCarregando, EstadoErro } from "@/components/estados";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

// Decide para onde cada pessoa vai depois de entrar.
export default function Inicio() {
  return (
    <Suspense
      fallback={
        <CartaoCentral titulo="Abrindo sua loja">
          <EstadoCarregando linhas={1} />
        </CartaoCentral>
      }
    >
      <Roteador />
    </Suspense>
  );
}

async function Roteador() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/entrar");
  // Equipe Kynovia sem loja própria vai para a área da plataforma.
  if (!sessao.tenantId && sessao.adminKynovia) redirect("/plataforma");
  if (!sessao.tenantId) redirect("/aguardando-convite");

  const supabase = await criarClienteServidor();
  const { data: loja, error } = await supabase.from("lojas").select("estado").maybeSingle();
  if (error) {
    return (
      <CartaoCentral titulo="Abrindo sua loja">
        <EstadoErro />
      </CartaoCentral>
    );
  }
  // Token com tenant, mas sem vínculo ativo no banco (ex.: removido): aguarda convite.
  if (!loja) redirect("/aguardando-convite");
  if (loja.estado === "configurando") redirect(sessao.papel === "dono" ? "/onboarding" : "/inicio");
  redirect("/inicio");
}
