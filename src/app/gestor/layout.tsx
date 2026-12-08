import type { Metadata, Viewport } from "next";
import { Suspense, type ReactNode } from "react";
import { LogOut, Store } from "lucide-react";
import { sair } from "@/app/(auth)/actions";
import { EstadoCarregando, SemPermissao } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { NOME_APP_GESTOR, NOME_CURTO_APP_GESTOR } from "@/lib/gestor";
import { estiloMarca, type Marca } from "@/lib/marca";
import { carregarMarcaLoja } from "@/lib/marca-servidor";
import { AbasGestor, BarraAbas } from "./abas";
import { RegistrarServiceWorker } from "./service-worker";

// App do gestor (M13): instalável, só leitura, para dono e gerente. Sem o menu do sistema.
// Cores e logo são os da loja (Configurações › Dados da loja); sem marca, o visual da Kynovia.

export async function generateMetadata(): Promise<Metadata> {
  const { sessao, versao } = await carregarMarcaLoja();
  const loja = `${encodeURIComponent(sessao.lojaId)}&v=${versao}`;
  return {
    title: { default: NOME_APP_GESTOR, template: `%s · ${NOME_CURTO_APP_GESTOR}` },
    description: "Vendas, caixa e avisos da loja no celular.",
    manifest: `/gestor/manifest.webmanifest?loja=${loja}`,
    appleWebApp: { capable: true, title: NOME_CURTO_APP_GESTOR, statusBarStyle: "default" },
    icons: { apple: `/gestor/icone/180?loja=${loja}` },
  };
}

// A cor da barra do celular vem da loja: uma <meta name="theme-color"> na casca (o React a leva ao <head>).
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function LayoutGestor({ children }: LayoutProps<"/gestor">) {
  return (
    <Suspense
      fallback={
        <Casca marca={null}>
          <EstadoCarregando linhas={3} />
        </Casca>
      }
    >
      <ComMarca>{children}</ComMarca>
    </Suspense>
  );
}

// O caixa vê a tela sem permissão. O banco também recusa: as funções do app exigem dono ou gerente.
async function ComMarca({ children }: { children: ReactNode }) {
  const { sessao, marca } = await carregarMarcaLoja();
  return (
    <Casca marca={marca}>
      {sessao.papel === "caixa" ? (
        <SemPermissao descricao="Este app é para dono e gerente. Use o sistema da loja para vender e cuidar do caixa." link={{ href: "/", texto: "Abrir o sistema da loja" }} />
      ) : (
        <Suspense fallback={<EstadoCarregando linhas={3} />}>{children}</Suspense>
      )}
    </Casca>
  );
}

function Casca({ marca, children }: { marca: Marca | null; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background" style={marca ? estiloMarca(marca) : undefined}>
      {marca && <meta name="theme-color" content={marca.cor} />}
      <header
        className={`sticky top-0 z-20 pt-[env(safe-area-inset-top)] ${marca ? "border-b-2 border-marca-destaque bg-primary text-primary-foreground" : "border-b bg-card"}`}
      >
        <div className="mx-auto flex h-16 max-w-xl items-center gap-3 px-4">
          {marca?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={marca.logoUrl} alt={`Logo da ${marca.nome}`} className="size-10 shrink-0 rounded-full bg-card object-cover ring-2 ring-marca-destaque" />
          ) : (
            <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${marca ? "ring-2 ring-marca-destaque" : "bg-subtle"}`}>
              <Store className="size-5" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1 leading-tight">
            <p className={`text-xs ${marca ? "text-marca-destaque" : "text-muted-foreground"}`}>{NOME_APP_GESTOR}</p>
            {marca ? <p className="truncate font-medium">{marca.nome}</p> : <p className="h-5 w-28 animate-pulse rounded bg-muted" />}
          </div>
          <form action={sair}>
            <Button type="submit" variant="ghost" size="sm" className={marca ? "text-primary-foreground hover:bg-white/10 hover:text-primary-foreground" : undefined}>
              <LogOut aria-hidden />
              Sair
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))]">{children}</main>
      <Suspense fallback={<BarraAbas caminho="" />}>
        <AbasGestor />
      </Suspense>
      <RegistrarServiceWorker />
    </div>
  );
}
