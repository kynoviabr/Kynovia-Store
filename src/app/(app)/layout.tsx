import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { NOMES_PAPEL } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Casca } from "./casca";
import { MenuConta } from "./menu-conta";
import { Navegacao } from "./navegacao";

// Casca da área logada (docs/ux/modernizacao-ux-cx.md): barra lateral flutuante, barra superior e gaveta no celular.
// A sessão é lida dentro de Suspense para não travar o layout inteiro.
export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <Casca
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
      {children}
    </Casca>
  );
}

async function Conta() {
  const sessao = await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data: loja } = await supabase.from("lojas").select("nome").maybeSingle();
  return <MenuConta email={sessao.email ?? ""} papel={NOMES_PAPEL[sessao.papel]} loja={loja?.nome ?? "Minha loja"} gestao={sessao.papel !== "caixa"} />;
}

async function NavegacaoComDados() {
  const sessao = await exigirLoja();
  const supabase = await criarClienteServidor();
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const vencidos = supabase.from("fiados").select("id", { count: "exact", head: true }).eq("estado", "aberto").lt("vencimento", hoje);
  if (sessao.papel === "caixa") return <Navegacao papel="caixa" vencidos={(await vencidos).count ?? 0} />;
  const [{ count }, { count: fiados }] = await Promise.all([
    supabase.from("perdas").select("id", { count: "exact", head: true }).eq("estado", "pendente"),
    vencidos,
  ]);
  return <Navegacao pendentes={count ?? 0} vencidos={fiados ?? 0} papel={sessao.papel} />;
}
