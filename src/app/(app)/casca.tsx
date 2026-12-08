"use client";

import { Suspense, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen, Store } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ContextoCasca } from "./contexto-casca";
import { tituloDaRota } from "./navegacao";

// Casca da área logada (docs/ux/modernizacao-ux-cx.md, Fase 1):
// barra lateral flutuante em vidro navy no desktop, que recolhe para só ícones;
// barra superior em vidro claro; no celular e no tablet o menu abre numa gaveta.

// Preferência de interface (não é dado de cliente): lembrada neste navegador.
const CHAVE = "kynovia:menu-recolhido";
const EVENTO = "kynovia:menu";
function lerRecolhida() {
  try {
    return localStorage.getItem(CHAVE) === "1";
  } catch {
    return false;
  }
}
function assinar(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener("storage", aviso);
  };
}

export function Casca({
  menu,
  marca,
  rodapeMenu,
  conta,
  children,
}: {
  menu: ReactNode;
  // Logo e nome da loja no topo do menu; sem ele, a marca da Kynovia.
  marca?: ReactNode;
  rodapeMenu?: ReactNode;
  conta: ReactNode;
  children: ReactNode;
}) {
  const recolhida = useSyncExternalStore(assinar, lerRecolhida, () => false);
  const [gaveta, setGaveta] = useState(false);

  function alternar() {
    try {
      localStorage.setItem(CHAVE, recolhida ? "0" : "1");
    } catch {}
    window.dispatchEvent(new Event(EVENTO));
  }

  return (
    <ContextoCasca.Provider value={{ recolhida }}>
      <TooltipProvider delayDuration={200}>
        <div
          className="flex min-h-full flex-1 bg-page print:block"
          style={{ ["--largura-menu" as string]: recolhida ? "72px" : "236px" }}
        >
          {/* Barra lateral flutuante (desktop) */}
          <aside
            className="vidro-navy fixed inset-y-3 left-3 z-40 hidden w-(--largura-menu) flex-col rounded-panel px-3 py-4 text-sidebar-foreground transition-[width] duration-200 ease-(--ease-saida) lg:flex print:hidden"
            aria-label="Menu"
          >
            <div className={`flex items-center ${recolhida ? "flex-col gap-3" : "justify-between"}`}>
              {marca ?? <Marca recolhida={recolhida} />}
              <button
                type="button"
                onClick={alternar}
                className="flex size-8 items-center justify-center rounded-full text-sidebar-foreground/60 transition-colors hover:bg-white/8 hover:text-sidebar-foreground"
                aria-label={recolhida ? "Abrir menu" : "Recolher menu"}
                title={recolhida ? "Abrir menu" : "Recolher menu"}
              >
                {recolhida ? <PanelLeftOpen className="size-[18px]" strokeWidth={1.75} aria-hidden /> : <PanelLeftClose className="size-[18px]" strokeWidth={1.75} aria-hidden />}
              </button>
            </div>
            <div className="mt-5 flex min-h-0 flex-1 flex-col overflow-y-auto">{menu}</div>
            {!recolhida && rodapeMenu && <div className="mt-3 border-t border-sidebar-border/60 pt-3">{rodapeMenu}</div>}
          </aside>

          {/* Gaveta (celular e tablet) */}
          <Sheet open={gaveta} onOpenChange={setGaveta}>
            <SheetContent
              side="left"
              className="vidro-navy w-[280px] max-w-[85vw] gap-0 rounded-r-panel border-0 bg-(--glass-navy) px-3 py-4 text-sidebar-foreground [&>[data-slot=sheet-close]]:text-sidebar-foreground"
            >
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SheetDescription className="sr-only">Telas da loja</SheetDescription>
              <ContextoCasca.Provider value={{ recolhida: false }}>
                {marca ?? <Marca recolhida={false} />}
                {/* Fecha a gaveta ao escolher uma tela. */}
                <div
                  className="mt-5 flex min-h-0 flex-1 flex-col overflow-y-auto"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("a")) setGaveta(false);
                  }}
                >
                  {menu}
                </div>
              </ContextoCasca.Provider>
              {rodapeMenu && <div className="mt-3 border-t border-sidebar-border/60 pt-3">{rodapeMenu}</div>}
            </SheetContent>
          </Sheet>

          <div className="flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-(--ease-saida) lg:pl-[calc(var(--largura-menu)+12px)] print:p-0">
            <header className="vidro-topo sticky top-0 z-30 flex h-14 items-center gap-3 px-4 sm:px-6 lg:px-8 print:hidden">
              <button
                type="button"
                onClick={() => setGaveta(true)}
                className="-ml-1 flex size-9 items-center justify-center rounded-full text-foreground hover:bg-subtle lg:hidden"
                aria-label="Abrir menu"
              >
                <Menu className="size-5" strokeWidth={1.75} aria-hidden />
              </button>
              <Suspense fallback={null}>
                <TituloTela />
              </Suspense>
              <div className="ml-auto flex items-center gap-2">{conta}</div>
            </header>
            <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 print:bg-transparent print:p-0">{children}</main>
          </div>
        </div>
      </TooltipProvider>
    </ContextoCasca.Provider>
  );
}

function Marca({ recolhida }: { recolhida: boolean }) {
  return (
    <div className={`flex items-center gap-2.5 ${recolhida ? "justify-center" : "px-2"}`}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary shadow-[0_6px_16px_-6px_var(--sidebar-glow),inset_0_1px_0_hsl(0_0%_100%/0.25)]">
        <Store className="size-4 text-sidebar-primary-foreground" strokeWidth={2} aria-hidden />
      </span>
      {!recolhida && <span className="font-heading text-[15px] font-semibold tracking-tight">Kynovia Store</span>}
    </div>
  );
}

// O endereço só existe na hora do acesso: fica dentro de Suspense para o build estático.
function TituloTela() {
  return <p className="truncate font-heading text-[15px] font-semibold tracking-tight">{tituloDaRota(usePathname())}</p>;
}
