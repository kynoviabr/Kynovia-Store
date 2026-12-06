import { COR_APP_GESTOR, COR_FUNDO_APP_GESTOR, NOME_APP_GESTOR, NOME_CURTO_APP_GESTOR } from "@/lib/gestor";

// Manifesto do app instalável (M13). Público: o navegador busca sem a sessão.
export function GET() {
  const manifesto = {
    id: "/gestor",
    name: NOME_APP_GESTOR,
    short_name: NOME_CURTO_APP_GESTOR,
    description: "Vendas, caixa e avisos da loja no celular.",
    lang: "pt-BR",
    start_url: "/gestor",
    scope: "/gestor",
    display: "standalone",
    orientation: "portrait",
    background_color: COR_FUNDO_APP_GESTOR,
    theme_color: COR_APP_GESTOR,
    icons: [
      { src: "/gestor/icone/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/gestor/icone/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/gestor/icone/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return Response.json(manifesto, {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" },
  });
}
