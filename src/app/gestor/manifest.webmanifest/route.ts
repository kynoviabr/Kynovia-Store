import { COR_FUNDO_APP_GESTOR, NOME_APP_GESTOR, NOME_CURTO_APP_GESTOR } from "@/lib/gestor";
import { marcaPorLoja } from "@/lib/marca-servidor";

// Manifesto do app instalável (M13), com a cor e o ícone da loja. Público: o navegador busca sem a sessão.
export async function GET(request: Request) {
  const busca = new URL(request.url).searchParams;
  const loja = busca.get("loja");
  const marca = await marcaPorLoja(loja);
  // A versão (data da última alteração da loja) troca o endereço do ícone quando o logo ou as cores mudam.
  const versao = busca.get("v") ?? "";
  const comVersao = /^[0-9a-z]{1,12}$/.test(versao) ? `&v=${versao}` : "";
  const sufixo = marca.propria || marca.logoUrl ? `?loja=${encodeURIComponent(loja ?? "")}${comVersao}` : "";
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
    theme_color: marca.cor,
    icons: [
      { src: `/gestor/icone/192${sufixo}`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `/gestor/icone/512${sufixo}`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `/gestor/icone/512${sufixo}`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return Response.json(manifesto, {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=600" },
  });
}
