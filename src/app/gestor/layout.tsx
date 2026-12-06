import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { LogOut, Store } from "lucide-react";
import { sair } from "@/app/(auth)/actions";
import { EstadoCarregando, SemPermissao } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { COR_APP_GESTOR, NOME_APP_GESTOR, NOME_CURTO_APP_GESTOR } from "@/lib/gestor";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { AbasGestor, BarraAbas } from "./abas";
import { RegistrarServiceWorker } from "./service-worker";

// App do gestor (M13): instalável, só leitura, para dono e gerente. Sem o menu do sistema.
export const metadata: Metadata = {
  title: { default: NOME_APP_GESTOR, template: `%s · ${NOME_CURTO_APP_GESTOR}` },
  description: "Vendas, caixa e avisos da loja no celular.",
  manifest: "/gestor/manifest.webmanifest",
  appleWebApp: { capable: true, title: NOME_CURTO_APP_GESTOR, statusBarStyle: "default" },
  icons: { apple: "/gestor/icone/180" },
};

export const viewport: Viewport = {
  themeColor: COR_APP_GESTOR,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function LayoutGestor({ children }: LayoutProps<"/gestor">) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-20 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Store className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-xs text-muted-foreground">{NOME_APP_GESTOR}</p>
            <Suspense fallback={<p className="h-5 w-24 animate-pulse rounded bg-muted" />}>
              <NomeLoja />
            </Suspense>
          </div>
          <form action={sair}>
            <Button type="submit" variant="ghost" size="sm">
              <LogOut aria-hidden />
              Sair
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
        <Suspense fallback={<EstadoCarregando linhas={3} />}>
          <Guarda>{children}</Guarda>
        </Suspense>
      </main>
      <Suspense fallback={<BarraAbas caminho="" />}>
        <AbasGestor />
      </Suspense>
      <RegistrarServiceWorker />
    </div>
  );
}

async function NomeLoja() {
  await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("lojas").select("nome").maybeSingle();
  return <p className="truncate font-medium">{data?.nome ?? "Minha loja"}</p>;
}

// Tela sem permissão para o caixa. O banco também recusa: as funções do app exigem dono ou gerente.
async function Guarda({ children }: { children: React.ReactNode }) {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") {
    return (
      <SemPermissao descricao="Este app é para dono e gerente. Use o sistema da loja para vender e cuidar do caixa." link={{ href: "/", texto: "Abrir o sistema da loja" }} />
    );
  }
  return children;
}

