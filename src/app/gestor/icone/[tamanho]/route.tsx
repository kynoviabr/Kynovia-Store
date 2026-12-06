import { ImageResponse } from "next/og";
import { COR_APP_GESTOR } from "@/lib/gestor";

const TAMANHOS = [180, 192, 512];

// Ícone do app (M13): um "K" branco sobre a cor do app, com margem para o recorte do Android.
export async function GET(_: Request, { params }: { params: Promise<{ tamanho: string }> }) {
  const pedido = Number((await params).tamanho);
  const tamanho = TAMANHOS.includes(pedido) ? pedido : 192;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: COR_APP_GESTOR }}>
        <div style={{ display: "flex", fontSize: tamanho * 0.5, fontWeight: 700, color: "white", fontFamily: "sans-serif", letterSpacing: -tamanho * 0.02 }}>K</div>
      </div>
    ),
    { width: tamanho, height: tamanho, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
