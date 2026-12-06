"use client";

import { useState, useSyncExternalStore } from "react";
import { Share, Smartphone, X } from "lucide-react";
import { NOME_APP_GESTOR } from "@/lib/gestor";
import { AvisosCelular, appInstalado } from "./avisos-celular";

const nadaMuda = () => () => {};

// Cartão "Instale o app" (no navegador) ou "Ligue os avisos" (já instalado). Fechar vale só para esta visita.
export function CartaoInstalacao({ chavePublica }: { chavePublica: string | null }) {
  const [fechado, setFechado] = useState(false);
  // Só no navegador dá para saber o aparelho e se o app está instalado; no servidor, nada aparece.
  const ambiente = useSyncExternalStore(
    nadaMuda,
    () => (appInstalado() ? "avisos" : /iPhone|iPad|iPod/.test(navigator.userAgent) ? "iphone" : "outro"),
    () => null,
  );
  const iphone = ambiente === "iphone";
  const modo = fechado || !ambiente ? "nada" : ambiente === "avisos" ? "avisos" : "instalar";

  if (modo === "nada") return null;
  if (modo === "avisos") {
    return (
      <div className="rounded-xl border bg-card p-4 shadow-card empty:hidden">
        <AvisosCelular chavePublica={chavePublica} compacto />
      </div>
    );
  }

  return (
    <section aria-labelledby="titulo-instalar" className="relative space-y-3 rounded-xl border border-primary/30 bg-primary-light p-4">
      <button type="button" onClick={() => setFechado(true)} aria-label="Fechar" className="absolute top-2 right-2 rounded-md p-1.5 text-muted-foreground hover:bg-card">
        <X className="size-4" aria-hidden />
      </button>
      <h2 id="titulo-instalar" className="flex items-center gap-2 pr-8 font-medium">
        <Smartphone className="size-4 text-primary" aria-hidden />
        Instale o app
      </h2>
      <p className="text-sm text-muted-foreground">Com o {NOME_APP_GESTOR} na tela do celular, você abre a loja com um toque e recebe os avisos de venda.</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        {iphone ? (
          <>
            <li>Abra esta página no Safari.</li>
            <li>
              Toque em Compartilhar <Share className="inline size-3.5 align-[-2px]" aria-label="(ícone de compartilhar)" />.
            </li>
            <li>Escolha &quot;Adicionar à Tela de Início&quot; e toque em Adicionar.</li>
            <li>Abra o app pela Tela de Início e ligue os avisos. Precisa do iOS 16.4 ou mais novo.</li>
          </>
        ) : (
          <>
            <li>Abra esta página no Chrome.</li>
            <li>Toque no menu (⋮) e escolha &quot;Instalar app&quot;.</li>
            <li>Abra o app pela tela inicial e ligue os avisos.</li>
          </>
        )}
      </ol>
    </section>
  );
}
