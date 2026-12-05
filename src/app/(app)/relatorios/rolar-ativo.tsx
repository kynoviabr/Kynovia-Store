"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Faixa de relatórios no celular: ao abrir, rola de lado até o relatório escolhido ficar à vista.
export function RolarAtivo({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const faixa = ref.current;
    const ativo = faixa?.querySelector<HTMLElement>("[aria-current=page]");
    if (!faixa || !ativo) return;
    faixa.scrollLeft =
      ativo.offsetLeft - (faixa.clientWidth - ativo.offsetWidth) / 2;
  });
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
