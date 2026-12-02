"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { Loader2, ScanBarcode, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TIPOS } from "@/lib/catalogo";
import { descreverVariacao, SITUACOES_ESTOQUE, type VariacaoEncontrada } from "@/lib/estoque";
import { buscarVariacoes } from "./actions";

// Abas do estoque. O caixa vê só Estoque e Perdas.
export function AbasEstoque({ papel, pendentes }: { papel: string; pendentes: number }) {
  const caminho = usePathname();
  const abas = [
    { href: "/estoque", rotulo: "Saldos", exato: true },
    { href: "/estoque/entradas", rotulo: "Entradas", gestao: true },
    { href: "/estoque/contagens", rotulo: "Contagens" },
    { href: "/estoque/perdas", rotulo: "Perdas", contador: pendentes },
    { href: "/estoque/locais", rotulo: "Locais", dono: true },
  ].filter((a) => (!a.gestao || papel !== "caixa") && (!a.dono || papel === "dono"));
  return (
    <nav aria-label="Estoque" className="flex flex-wrap gap-1 border-b">
      {abas.map((a) => {
        const ativa = a.exato
          ? caminho === a.href || (caminho.startsWith("/estoque/") && !abas.some((b) => !b.exato && caminho.startsWith(b.href)))
          : caminho.startsWith(a.href);
        return (
          <Link
            key={a.href}
            href={a.href}
            aria-current={ativa ? "page" : undefined}
            className={
              ativa
                ? "-mb-px flex items-center gap-1.5 border-b-2 border-primary px-3 py-2 text-sm font-medium"
                : "-mb-px flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
            }
          >
            {a.rotulo}
            {a.contador ? (
              <span className="rounded-full bg-warning-bg px-1.5 text-xs font-medium text-warning">
                {a.contador}
                <span className="sr-only"> pendentes</span>
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

// Campo para o leitor de código de barras e para a busca pelo nome.
// Enter com código exato escolhe na hora; digitando, aparece a lista.
export function SeletorVariacao({
  id = "seletor-variacao",
  rotulo = "Produto",
  aoEscolher,
  autoFocus,
  erro,
  ajuda = "Bipe o código de barras ou digite o nome.",
  mostrarSaldo = true,
  aoEnter,
}: {
  id?: string;
  rotulo?: string;
  aoEscolher: (v: VariacaoEncontrada) => void;
  autoFocus?: boolean;
  erro?: string;
  ajuda?: string;
  // Na contagem o saldo do sistema não aparece, para não induzir quem conta.
  mostrarSaldo?: boolean;
  // Trata o Enter antes da busca (ex.: a leitura direta da contagem). Devolve true se resolveu.
  aoEnter?: (termo: string) => Promise<boolean>;
}) {
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState<VariacaoEncontrada[] | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [buscando, iniciar] = useTransition();
  const campo = useRef<HTMLInputElement>(null);
  const ultimaBusca = useRef(0);

  function buscar(valor: string, escolherExato: boolean) {
    const numero = ++ultimaBusca.current;
    iniciar(async () => {
      const lista = await buscarVariacoes(valor);
      if (numero !== ultimaBusca.current) return;
      const exato = lista.filter((v) => v.exato);
      if (escolherExato && exato.length === 1) {
        escolher(exato[0]);
        return;
      }
      setResultados(lista);
      setAviso(lista.length ? null : `Nada encontrado para "${valor}".`);
    });
  }

  // Busca pelo nome enquanto digita, com uma pausa curta.
  useEffect(() => {
    const valor = termo.trim();
    if (valor.length < 2 || /^\d{6,}$/.test(valor)) return;
    const t = setTimeout(() => buscar(valor, false), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termo]);

  function escolher(v: VariacaoEncontrada) {
    aoEscolher(v);
    setTermo("");
    setResultados(null);
    setAviso(null);
    campo.current?.focus();
  }

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const valor = termo.trim();
    if (!valor) return;
    if (!aoEnter) return buscar(valor, true);
    iniciar(async () => {
      if (await aoEnter(valor)) {
        setTermo("");
        setResultados(null);
        setAviso(null);
      } else buscar(valor, false);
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
          placeholder="Código de barras, código ou nome"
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
          {resultados.map((v) => (
            <li key={v.id} role="option" aria-selected={false}>
              <button
                type="button"
                onClick={() => escolher(v)}
                className="flex w-full items-center justify-between gap-3 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
              >
                <span>
                  <span className="block">{descreverVariacao(v)}</span>
                  <span className="block text-xs text-muted-foreground">{[v.ean, v.codigo].filter(Boolean).join(" · ")}</span>
                </span>
                {mostrarSaldo && <span className="shrink-0 text-xs text-muted-foreground">Saldo {v.saldo}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const TODOS = "todos";

export function FiltrosEstoque({
  termo,
  marca,
  tipo,
  situacao,
  marcas,
}: {
  termo: string;
  marca: string;
  tipo: string;
  situacao: string;
  marcas: { id: string; nome: string }[];
}) {
  const [valores, setValores] = useState({ marca: marca || TODOS, tipo: tipo || TODOS, situacao: situacao || TODOS });
  return (
    <form action="/estoque" className="flex flex-wrap items-end gap-3" role="search">
      <div className="min-w-60 flex-1 space-y-1.5">
        <Label htmlFor="q">Buscar</Label>
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-texto-suave" aria-hidden />
          <Input id="q" name="q" defaultValue={termo} placeholder="Nome, marca, EAN ou código" className="h-9 pl-8" autoFocus />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filtro-marca">Marca</Label>
        <input type="hidden" name="marca" value={valores.marca === TODOS ? "" : valores.marca} />
        <Select value={valores.marca} onValueChange={(v) => setValores((s) => ({ ...s, marca: v }))}>
          <SelectTrigger id="filtro-marca" className="h-9 w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todas</SelectItem>
            {marcas.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filtro-tipo">Tipo</Label>
        <input type="hidden" name="tipo" value={valores.tipo === TODOS ? "" : valores.tipo} />
        <Select value={valores.tipo} onValueChange={(v) => setValores((s) => ({ ...s, tipo: v }))}>
          <SelectTrigger id="filtro-tipo" className="h-9 w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos</SelectItem>
            {Object.entries(TIPOS).map(([codigo, nome]) => (
              <SelectItem key={codigo} value={codigo}>
                {nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filtro-situacao">Situação</Label>
        <input type="hidden" name="situacao" value={valores.situacao === TODOS ? "" : valores.situacao} />
        <Select value={valores.situacao} onValueChange={(v) => setValores((s) => ({ ...s, situacao: v }))}>
          <SelectTrigger id="filtro-situacao" className="h-9 w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(SITUACOES_ESTOQUE).map(([codigo, nome]) => (
              <SelectItem key={codigo} value={codigo}>
                {nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" variant="outline" className="h-9">
        Buscar
      </Button>
      {(termo || marca || tipo || situacao) && (
        <Button asChild variant="ghost" className="h-9">
          <Link href="/estoque">Limpar</Link>
        </Button>
      )}
    </form>
  );
}
