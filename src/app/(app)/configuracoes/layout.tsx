import { Suspense } from "react";
import { VoltarConfiguracoes } from "./voltar";

export default function LayoutConfiguracoes({ children }: LayoutProps<"/configuracoes">) {
  return (
    <div className="space-y-4">
      {/* usePathname só existe na hora do acesso: em rota dinâmica ele precisa de Suspense. */}
      <Suspense fallback={null}>
        <div className="mx-auto max-w-5xl">
          <VoltarConfiguracoes />
        </div>
      </Suspense>
      {children}
    </div>
  );
}
