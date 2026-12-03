import { Suspense } from "react";
import { LogOut, Store } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { NOMES_PAPEL } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { sair } from "@/app/(auth)/actions";
import { Navegacao } from "./navegacao";

// Casca da área logada: barra lateral navy de 220 px e conteúdo no fundo da página.
// A sessão é lida dentro de Suspense para não travar o layout inteiro.
export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-full flex-1">
      <aside className="flex w-[220px] shrink-0 flex-col gap-6 bg-sidebar px-3 py-5 text-sidebar-foreground print:hidden">
        <div className="flex items-center gap-2 px-3">
          <Store className="size-5" aria-hidden />
          <span className="font-heading font-semibold">Kynovia Store</span>
        </div>
        {/* usePathname só existe na hora do acesso: em rota dinâmica ele precisa de Suspense. */}
        <Suspense fallback={<Skeleton className="h-28 w-full bg-sidebar-accent" />}>
          <NavegacaoComDados />
        </Suspense>
        <div className="mt-auto space-y-2 border-t border-sidebar-border px-3 pt-4">
          <Suspense fallback={<Skeleton className="h-8 w-full bg-sidebar-accent" />}>
            <Usuario />
          </Suspense>
          <form action={sair}>
            <button
              type="submit"
              className="flex items-center gap-2 text-sm text-sidebar-foreground/80 hover:text-sidebar-foreground"
            >
              <LogOut className="size-4" aria-hidden />
              Sair
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-page px-8 py-6 print:bg-transparent print:p-0">{children}</main>
    </div>
  );
}

async function Usuario() {
  const sessao = await exigirLoja();
  return (
    <div className="min-w-0 text-sm">
      <p className="truncate">{sessao.email}</p>
      <p className="text-xs text-sidebar-foreground/70">{NOMES_PAPEL[sessao.papel]}</p>
    </div>
  );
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
