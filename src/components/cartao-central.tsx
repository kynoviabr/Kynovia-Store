import type { ReactNode } from "react";
import { Store } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Cartão centralizado usado no login, no onboarding e nas telas de convite.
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
    <main className="flex min-h-full flex-1 flex-col items-center justify-center bg-page px-4 py-10">
      <div className={`w-full ${largura} space-y-6`}>
        <div className="flex items-center justify-center gap-2 text-navy">
          <Store className="size-5" aria-hidden />
          <span className="font-heading text-lg font-semibold">Kynovia Store</span>
        </div>
        {topo}
        <Card className="rounded-[var(--radius-card)] shadow-card">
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
