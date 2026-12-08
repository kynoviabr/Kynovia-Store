// Service worker do app do gestor (M13). Só recebe notificações e abre a tela certa ao tocar.
// Não guarda dados da loja nem do cliente.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (evento) => evento.waitUntil(self.clients.claim()));

self.addEventListener("push", (evento) => {
  let dados = {};
  try {
    dados = evento.data ? evento.data.json() : {};
  } catch {
    dados = { texto: evento.data ? evento.data.text() : "" };
  }
  const titulo = dados.titulo || "Kynovia Loja Gestor";
  evento.waitUntil(
    self.registration.showNotification(titulo, {
      body: dados.texto || "",
      tag: dados.tag,
      icon: dados.icone && dados.icone.startsWith("/gestor/icone/") ? dados.icone : "/gestor/icone/192",
      badge: "/gestor/icone/192",
      lang: "pt-BR",
      data: { url: dados.url || "/gestor" },
    }),
  );
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  const caminho = (evento.notification.data && evento.notification.data.url) || "/gestor";
  // Só abre telas do próprio app.
  const destino = new URL(caminho.startsWith("/gestor") ? caminho : "/gestor", self.location.origin).href;
  evento.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
      for (const janela of janelas) {
        if (new URL(janela.url).pathname.startsWith("/gestor") && "navigate" in janela) {
          return janela.focus().then(() => janela.navigate(destino));
        }
      }
      return self.clients.openWindow(destino);
    }),
  );
});
