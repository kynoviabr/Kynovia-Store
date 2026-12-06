"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { RotateCw, WifiOff } from "lucide-react";
import { formatarHora } from "@/lib/formatos";

// Mantém a tela atualizada: a cada minuto com o app aberto, ao voltar para o app e ao puxar
// a tela para baixo. Sem conexão, mostra o aviso e quando foi a última atualização.
export function Atualizador({ geradoEm }: { geradoEm: string }) {
  const router = useRouter();
  const [atualizando, iniciar] = useTransition();
  const [online, setOnline] = useState(true);
  const [puxando, setPuxando] = useState(0);
  const inicioToque = useRef<number | null>(null);

  useEffect(() => {
    const atualizar = () => {
      if (document.visibilityState === "visible" && navigator.onLine) iniciar(() => router.refresh());
    };
    const mudarRede = () => setOnline(navigator.onLine);
    mudarRede();
    const relogio = window.setInterval(atualizar, 60_000);
    document.addEventListener("visibilitychange", atualizar);
    window.addEventListener("online", mudarRede);
    window.addEventListener("offline", mudarRede);

    // Puxar para atualizar: só quando a página está no topo.
    const comecar = (e: TouchEvent) => {
      inicioToque.current = window.scrollY <= 0 ? e.touches[0].clientY : null;
    };
    const mover = (e: TouchEvent) => {
      if (inicioToque.current !== null) setPuxando(Math.max(0, Math.min(90, e.touches[0].clientY - inicioToque.current)));
    };
    const soltar = () => {
      setPuxando((p) => {
        if (p >= 70) atualizar();
        return 0;
      });
      inicioToque.current = null;
    };
    window.addEventListener("touchstart", comecar, { passive: true });
    window.addEventListener("touchmove", mover, { passive: true });
    window.addEventListener("touchend", soltar);
    return () => {
      window.clearInterval(relogio);
      document.removeEventListener("visibilitychange", atualizar);
      window.removeEventListener("online", mudarRede);
      window.removeEventListener("offline", mudarRede);
      window.removeEventListener("touchstart", comecar);
      window.removeEventListener("touchmove", mover);
      window.removeEventListener("touchend", soltar);
    };
  }, [router]);

  return (
    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground" aria-live="polite">
      {online ? (
        <span>Atualizado às {formatarHora(geradoEm)}</span>
      ) : (
        <span className="flex items-center gap-1.5 font-medium text-warning">
          <WifiOff className="size-3.5" aria-hidden />
          Sem conexão. Última atualização às {formatarHora(geradoEm)}.
        </span>
      )}
      <button
        type="button"
        onClick={() => iniciar(() => router.refresh())}
        disabled={atualizando || !online}
        className="flex items-center gap-1 rounded-md px-2 py-1 font-medium text-primary hover:bg-subtle disabled:opacity-50"
        style={puxando ? { transform: `translateY(${puxando / 3}px)` } : undefined}
      >
        <RotateCw className={`size-3.5 ${atualizando || puxando >= 70 ? "animate-spin" : ""}`} aria-hidden />
        {atualizando ? "Atualizando…" : "Atualizar"}
      </button>
    </div>
  );
}
