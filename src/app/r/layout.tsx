import type { Metadata } from "next";

// Recibo digital (M5): páginas públicas, fora dos buscadores e sem mandar o endereço adiante.
export const metadata: Metadata = {
  title: "Recibo",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function LayoutRecibo({ children }: LayoutProps<"/r">) {
  return <main className="flex flex-1 justify-center bg-page px-4 py-8 print:bg-transparent print:p-0">{children}</main>;
}
