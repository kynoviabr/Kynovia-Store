"use client";

import { useEffect, useRef, useState, useTransition, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Loader2, ScanBarcode } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Campo para o leitor de código de barras e para a busca pelo nome.
// Enter com código exato escolhe na hora; digitando, aparece a lista.
// Serve ao estoque (M3) e ao PDV (M4), cada um com a própria busca.
export function SeletorBusca<T extends { id: string; exato: boolean }>({
  id,
  rotulo,
  buscar,
  aoEscolher,
  renderizar,
  autoFocus,
  erro,
  ajuda = "Bipe o código de barras ou digite o nome.",
  aoEnter,
  campoRef,
  placeholder = "Código de barras, código ou nome",
}: {
  id: string;
  rotulo: string;
  buscar: (termo: string) => Promise<T[]>;
  aoEscolher: (item: T) => void;
  renderizar: (item: T) => ReactNode;
  autoFocus?: boolean;
  erro?: string;
  ajuda?: string;
  // Trata o Enter antes da busca (ex.: a leitura direta da contagem). Devolve true se resolveu.
  aoEnter?: (termo: string) => Promise<boolean>;
  // Para quem usa focar o campo de fora (ex.: atalho F2 no PDV).
  campoRef?: RefObject<HTMLInputElement | null>;
  placeholder?: string;
}) {
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState<T[] | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [buscando, iniciar] = useTransition();
  const campoInterno = useRef<HTMLInputElement>(null);
  const campo = campoRef ?? campoInterno;
  const ultimaBusca = useRef(0);

  function limpar() {
    setTermo("");
    setResultados(null);
    setAviso(null);
  }

  function escolher(item: T) {
    aoEscolher(item);
    limpar();
    campo.current?.focus();
  }

  function pesquisar(valor: string, escolherExato: boolean) {
    const numero = ++ultimaBusca.current;
    iniciar(async () => {
      const lista = await buscar(valor);
      if (numero !== ultimaBusca.current) return;
      const exatos = lista.filter((v) => v.exato);
      if (escolherExato && exatos.length === 1) return escolher(exatos[0]);
      setResultados(lista);
      setAviso(lista.length ? null : `Nada encontrado para "${valor}".`);
    });
  }

  // Busca pelo nome enquanto digita, com uma pausa curta. Números longos são do leitor.
  useEffect(() => {
    const valor = termo.trim();
    if (valor.length < 2 || /^\d{6,}$/.test(valor)) return;
    const t = setTimeout(() => pesquisar(valor, false), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termo]);

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") return limpar();
    if (e.key !== "Enter") return;
    e.preventDefault();
    const valor = termo.trim();
    if (!valor) return;
    if (!aoEnter) return pesquisar(valor, true);
    iniciar(async () => {
      if (await aoEnter(valor)) limpar();
      else pesquisar(valor, false);
    });
  }

  return (
    <div className="relative space-y-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <div className="relative">
        <ScanBarcode className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-texto-suave" aria-hidden />
        <Input
          id={id}
          ref={campo}
          value={termo}
          onChange={(e) => {
            setTermo(e.target.value);
            if (!e.target.value) setResultados(null);
          }}
          onKeyDown={aoTeclar}
          placeholder={placeholder}
          className="h-9 pl-8"
          autoFocus={autoFocus}
          autoComplete="off"
          aria-invalid={Boolean(erro) || undefined}
          aria-describedby={`${id}-ajuda`}
          aria-expanded={Boolean(resultados?.length)}
          aria-controls={`${id}-lista`}
          role="combobox"
        />
        {buscando && <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-texto-suave" aria-hidden />}
      </div>
      <p id={`${id}-ajuda`} className={erro || aviso ? "text-xs text-destructive" : "text-xs text-muted-foreground"} role={aviso ? "alert" : undefined}>
        {erro ?? aviso ?? ajuda}
      </p>
      {resultados && resultados.length > 0 && (
        <ul id={`${id}-lista`} role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border bg-popover p-1 shadow-md">
          {resultados.map((item) => (
            <li key={item.id} role="option" aria-selected={false}>
              <button
                type="button"
                onClick={() => escolher(item)}
                className="flex w-full items-center justify-between gap-3 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
              >
                {renderizar(item)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
