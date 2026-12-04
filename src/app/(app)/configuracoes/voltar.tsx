"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";

// "Voltar para Configurações" nas telas de dentro; some na página principal.
export function VoltarConfiguracoes() {
  const caminho = usePathname();
  if (caminho === "/configuracoes") return null;
  return (
    <Link href="/configuracoes" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      Configurações
    </Link>
  );
}
