import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { AbasEstoque } from "./componentes";

export default function LayoutEstoque({ children }: LayoutProps<"/estoque">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Suspense fallback={<Skeleton className="h-9 w-full" />}>
        <Abas />
      </Suspense>
      {children}
    </div>
  );
}

async function Abas() {
  const sessao = await exigirLoja();
  const supabase = await criarClienteServidor();
  // Dono e gerente contam todas as pendentes; o caixa, as próprias.
  const { count } = await supabase.from("perdas").select("id", { count: "exact", head: true }).eq("estado", "pendente");
  return <AbasEstoque papel={sessao.papel} pendentes={sessao.papel === "caixa" ? 0 : (count ?? 0)} />;
}
