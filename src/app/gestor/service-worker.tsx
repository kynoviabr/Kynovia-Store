"use client";

import { useEffect } from "react";

// Registra o service worker do app (só recebe notificações e abre a tela certa ao tocar).
export function RegistrarServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/gestor-sw.js", { scope: "/gestor" }).catch(() => {});
  }, []);
  return null;
}
