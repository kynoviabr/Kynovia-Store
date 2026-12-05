"use client";

import Form from "next/form";
import { useEffect, useRef, type ComponentProps } from "react";

// Filtro que aplica sozinho (docs/ux/modernizacao-ux-cx.md, Fase 1):
// texto e data aplicam após uma pausa curta na digitação; listas e caixas de marcar aplicam na hora.
// O filtro continua no endereço da página, para compartilhar o link. O botão de envio fica
// só para leitor de tela e teclado (Enter), sem aparecer na tela.
export function FormularioFiltro({ className, children, ...props }: Omit<ComponentProps<typeof Form>, "action"> & { action: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const ultimo = useRef<string | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function serializar() {
    const form = ref.current;
    if (!form) return "";
    return new URLSearchParams(new FormData(form) as unknown as Record<string, string>).toString();
  }

  function conferir() {
    const form = ref.current;
    if (!form) return;
    const atual = serializar();
    if (ultimo.current === null) {
      ultimo.current = atual;
      return;
    }
    if (atual === ultimo.current) return;
    const foco = document.activeElement as HTMLInputElement | null;
    const digitando = foco && form.contains(foco) && foco.tagName === "INPUT" && ["text", "search", "number", "tel", "email", "date", "month"].includes(foco.type);
    clearTimeout(espera.current);
    espera.current = setTimeout(
      () => {
        if (!ref.current || !ref.current.checkValidity()) return;
        const agora = serializar();
        if (agora === ultimo.current) return;
        ultimo.current = agora;
        ref.current.requestSubmit();
      },
      digitando ? (foco.type === "date" || foco.type === "month" ? 700 : 400) : 0,
    );
  }

  // Selects controlados mudam um campo escondido ao renderizar: confere depois de cada render.
  useEffect(() => {
    conferir();
  });
  useEffect(() => () => clearTimeout(espera.current), []);

  return (
    <Form
      ref={ref}
      replace
      scroll={false}
      onInput={conferir}
      onChange={conferir}
      onSubmit={() => {
        ultimo.current = serializar();
      }}
      className={`${className ?? ""} [&_button[type=submit]]:sr-only`}
      {...props}
    >
      {children}
    </Form>
  );
}
