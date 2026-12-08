import { ImageResponse } from "next/og";
import { marcaPorLoja } from "@/lib/marca-servidor";

const TAMANHOS = [180, 192, 512];

// Ícone do app (M13): o logo da loja sobre a cor da loja, com margem para o recorte do Android.
// Sem logo, um "K" na cor da loja (ou da Kynovia).
export async function GET(request: Request, { params }: { params: Promise<{ tamanho: string }> }) {
  const pedido = Number((await params).tamanho);
  const tamanho = TAMANHOS.includes(pedido) ? pedido : 192;
  const marca = await marcaPorLoja(new URL(request.url).searchParams.get("loja"));
  const logo = Math.round(tamanho * 0.8);
  const imagem = await baixarLogo(marca.logoUrl);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: marca.cor }}>
        {imagem ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imagem} width={logo} height={logo} alt="" style={{ borderRadius: logo / 2, objectFit: "cover" }} />
        ) : (
          <div style={{ display: "flex", fontSize: tamanho * 0.5, fontWeight: 700, color: "white", fontFamily: "sans-serif" }}>K</div>
        )}
      </div>
    ),
    { width: tamanho, height: tamanho, headers: { "Cache-Control": "public, max-age=3600" } },
  );
}

// Baixa o logo do Storage da própria loja e devolve como data URL. Falhou ou não é imagem: sem logo.
async function baixarLogo(url: string | null) {
  if (!url) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(5_000), cache: "no-store" });
    const tipo = r.headers.get("content-type") ?? "";
    if (!r.ok || !/^image\/(png|jpeg|webp)$/.test(tipo)) return null;
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length > 2 * 1024 * 1024) return null;
    return `data:${tipo};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}
