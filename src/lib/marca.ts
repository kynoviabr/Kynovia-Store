import type { CSSProperties } from "react";
import { COR_APP_GESTOR, COR_FUNDO_APP_GESTOR } from "@/lib/gestor";

// Marca da loja no app do gestor: cor principal, cor de destaque e logo, por loja.
// Sem cor salva, vale o visual da Kynovia. As cores chegam como #rrggbb do banco.

export type Marca = { nome: string; logoUrl: string | null; cor: string; destaque: string; propria: boolean };

export const COR_DESTAQUE_PADRAO = "#e8e7ff";
const HEX = /^#[0-9a-f]{6}$/i;

export function urlLogo(logoPath: string | null | undefined) {
  if (!logoPath) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  return base ? `${base}/storage/v1/object/public/logos/${logoPath.split("/").map(encodeURIComponent).join("/")}` : null;
}

export function montarMarca(d: { nome?: string | null; logo_path?: string | null; cor_marca?: string | null; cor_destaque?: string | null } | null): Marca {
  const cor = d?.cor_marca && HEX.test(d.cor_marca) ? d.cor_marca : null;
  const destaque = d?.cor_destaque && HEX.test(d.cor_destaque) ? d.cor_destaque : null;
  return {
    nome: d?.nome ?? "Minha loja",
    logoUrl: urlLogo(d?.logo_path),
    cor: cor ?? COR_APP_GESTOR,
    destaque: destaque ?? COR_DESTAQUE_PADRAO,
    propria: Boolean(cor),
  };
}

// Luminância relativa (WCAG), para escolher texto claro ou escuro sobre a cor.
function luminancia(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const textoSobre = (hex: string) => (luminancia(hex) > 0.35 ? "#111827" : COR_FUNDO_APP_GESTOR);

// Contraste entre duas cores (1 a 21). Usado para avisar o dono de combinações difíceis de ler.
export function contraste(a: string, b: string) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

// Variáveis CSS que trocam o tema dentro do app do gestor. As telas continuam usando
// só os tokens (bg-primary, text-primary...), então nenhuma página recebe hex.
export function estiloMarca(m: Marca): CSSProperties {
  return {
    "--primary": m.cor,
    "--primary-dark": m.cor,
    "--primary-foreground": textoSobre(m.cor),
    "--primary-light": `color-mix(in srgb, ${m.cor} 10%, white)`,
    "--ring": m.cor,
    "--marca-destaque": m.destaque,
    "--marca-texto": textoSobre(m.cor),
  } as CSSProperties;
}

// Tema do sistema completo com a marca da loja, como regras CSS para :root.
// Vale também nas janelas e menus que abrem fora da casca. As cores já vêm validadas (#rrggbb).
export function cssMarcaSistema(m: Marca) {
  if (!HEX.test(m.cor) || !HEX.test(m.destaque)) return "";
  // A barra lateral leva texto branco: com cor clara, usa uma versão escurecida da cor.
  const base = textoSobre(m.cor) === COR_FUNDO_APP_GESTOR ? m.cor : `color-mix(in srgb, ${m.cor} 35%, black)`;
  const vars: Record<string, string> = {
    "--primary": m.cor,
    "--primary-dark": `color-mix(in srgb, ${m.cor} 85%, black)`,
    "--primary-foreground": textoSobre(m.cor),
    "--primary-light": `color-mix(in srgb, ${m.cor} 10%, white)`,
    "--primary-glow": `color-mix(in srgb, ${m.cor} 70%, transparent)`,
    "--ring": m.cor,
    "--sidebar-background": base,
    "--glass-navy": `color-mix(in srgb, ${base} 94%, transparent)`,
    "--sidebar-primary": m.destaque,
    "--sidebar-primary-foreground": textoSobre(m.destaque),
    "--sidebar-glow": `color-mix(in srgb, ${m.destaque} 55%, transparent)`,
    "--sidebar-accent": `color-mix(in srgb, ${base} 82%, white)`,
    "--sidebar-border": `color-mix(in srgb, ${base} 70%, white)`,
    "--sidebar-ring": m.destaque,
    "--marca-destaque": m.destaque,
    "--marca-texto": textoSobre(m.cor),
  };
  return `:root{${Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(";")}}`;
}
