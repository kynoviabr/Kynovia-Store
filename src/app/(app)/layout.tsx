import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { NOMES_PAPEL } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarAtencao, itensAtencao } from "@/lib/atencao";
import { cssMarcaSistema } from "@/lib/marca";
import { carregarMarcaLoja } from "@/lib/marca-servidor";
import { AvisoVendas } from "./aviso-vendas/aviso-vendas";
import { BuscaGlobal } from "./busca/busca-global";
import { Casca } from "./casca";
import { CentralAtencao } from "./central-atencao";
import { MenuConta } from "./menu-conta";
import { MarcaMenu } from "./marca-menu";
import { Navegacao } from "./navegacao";

// Casca da área logada (docs/ux/modernizacao-ux-cx.md): barra lateral flutuante, barra superior e gaveta no celular.
// A sessão é lida dentro de Suspense para não travar o layout inteiro.
export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <Casca
      marca={
        <Suspense fallback={<Skeleton className="h-8 w-full bg-white/8" />}>
          <MarcaDaLoja />
        </Suspense>
      }
      menu={
        <Suspense fallback={<Skeleton className="h-64 w-full bg-white/8" />}>
          <NavegacaoComDados />
        </Suspense>
      }
      conta={
        <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
          <Conta />
        </Suspense>
      }
    >
      <Suspense fallback={null}>
        <EstiloMarca />
      </Suspense>
      {children}
    </Casca>
  );
}

async function Conta() {
  const sessao = await exigirLoja();
  const supabase = await criarClienteServidor();
  const [{ data: loja }, atencao, vendas] = await Promise.all([
    supabase.from("lojas").select("nome").maybeSingle(),
    carregarAtencao(),
    supabase.rpc("vendas_novas"),
  ]);
  return (
    <>
      <BuscaGlobal gestao={sessao.papel !== "caixa"} />
      <AvisoVendas inicial={vendas.error ? null : Number((vendas.data as { novas?: number } | null)?.novas ?? 0)} gestao={sessao.papel !== "caixa"} />
      <CentralAtencao itens={atencao ? itensAtencao(atencao) : null} />
      <MenuConta email={sessao.email ?? ""} papel={NOMES_PAPEL[sessao.papel]} loja={loja?.nome ?? "Minha loja"} gestao={sessao.papel !== "caixa"} />
    </>
  );
}

// Contadores do menu vêm da mesma consulta do sino de avisos (carregarAtencao usa cache por acesso).
async function NavegacaoComDados() {
  const [sessao, a] = await Promise.all([exigirLoja(), carregarAtencao()]);
  return <Navegacao pendentes={a?.perdas_pendentes ?? 0} vencidos={a?.fiados_vencidos.quantidade ?? 0} papel={sessao.papel} />;
}

// Marca da loja (Configurações › Dados da loja): logo e nome no menu.
async function MarcaDaLoja() {
  const { marca } = await carregarMarcaLoja();
  return <MarcaMenu nome={marca.nome} logoUrl={marca.logoUrl} />;
}

// Cores da loja no sistema todo. Sem cores salvas, fica o visual da Kynovia.
async function EstiloMarca() {
  const { marca } = await carregarMarcaLoja();
  if (!marca.propria) return null;
  return <style>{cssMarcaSistema(marca)}</style>;
}
