import { Gem, Gift, Package, Sparkles, SprayCan, Droplets, type LucideIcon } from "lucide-react";

// Produto sem foto (docs/ux/modernizacao-ux-cx.md, Fase 2, item 12): ícone do tipo em fundo suave,
// para a vitrine e as listas não parecerem um catálogo quebrado.
const ICONES: Record<string, LucideIcon> = {
  perfume: SprayCan,
  cosmetico: Sparkles,
  corpo: Droplets,
  acessorio: Gem,
  kit: Gift,
};

export function SemFoto({ tipo, grande, className }: { tipo?: string | null; grande?: boolean; className?: string }) {
  const Icone = (tipo && ICONES[tipo]) || Package;
  return (
    <div className={`flex size-full items-center justify-center bg-primary/6 text-primary/45 ${className ?? ""}`} aria-hidden>
      <Icone className={grande ? "size-10" : "size-4"} strokeWidth={grande ? 1.25 : 1.75} />
    </div>
  );
}
