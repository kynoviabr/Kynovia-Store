import type { ReactNode } from "react";
import { Store } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Cartão centralizado usado no login, no onboarding e nas telas de convite.
// Telas de entrada: luz de fundo da marca e cartão em vidro (docs/ux/modernizacao-ux-cx.md, 5A).
export function CartaoCentral({
  titulo,
  descricao,
  children,
  topo,
  rodape,
  largura = "max-w-md",
}: {
  titulo: string;
  descricao?: ReactNode;
  children: ReactNode;
  topo?: ReactNode;
  rodape?: ReactNode;
  largura?: string;
}) {
  return (
    <main className="luz-marca flex min-h-full flex-1 flex-col items-center justify-center px-4 py-10">
      <div className={`w-full ${largura} space-y-6`}>
        <div className="flex items-center justify-center gap-2.5 text-navy">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary shadow-[0_8px_20px_-8px_hsl(243_100%_68%/0.8),inset_0_1px_0_hsl(0_0%_100%/0.25)]">
            <Store className="size-[18px] text-white" aria-hidden />
          </span>
          <span className="font-heading text-lg font-semibold tracking-tight">Kynovia Store</span>
        </div>
        {topo}
        <Card className="vidro-flutuante rounded-2xl bg-(--glass-claro) py-6 ring-0">
          <CardHeader>
            <CardTitle className="font-heading text-xl">{titulo}</CardTitle>
            {descricao && <CardDescription>{descricao}</CardDescription>}
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
        {rodape}
      </div>
    </main>
  );
}
