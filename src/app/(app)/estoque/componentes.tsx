"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Boxes, ClipboardList, PackagePlus, PackageX, Search } from "lucide-react";
import { SeletorBusca } from "@/components/seletor-busca";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GENEROS, TIPOS } from "@/lib/catalogo";
import { descreverVariacao, SITUACOES_ESTOQUE, type VariacaoEncontrada } from "@/lib/estoque";
import { buscarVariacoes } from "./actions";
import { FormularioFiltro } from "@/components/formulario-filtro";

// Abas do estoque (docs/ux/modernizacao-ux-cx.md, item 13): só o que é de Estoque, em pílulas.
// Recompra (Relatórios) e Locais (Configurações) aparecem como atalhos no contexto, não como abas.
// O caixa vê só Saldos, Contagens e Perdas.
export function AbasEstoque({ papel, pendentes }: { papel: string; pendentes: number }) {
  const caminho = usePathname();
  const abas = [
    { href: "/estoque", rotulo: "Saldos", icone: Boxes, exato: true },
    { href: "/estoque/entradas", rotulo: "Entradas", icone: PackagePlus, gestao: true },
    { href: "/estoque/contagens", rotulo: "Contagens", icone: ClipboardList },
    { href: "/estoque/perdas", rotulo: "Perdas", icone: PackageX, contador: pendentes },
  ].filter((a) => !a.gestao || papel !== "caixa");
  return (
    <nav aria-label="Estoque" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 [scrollbar-width:none]">
      <div className="inline-flex items-center gap-1 rounded-full border bg-card p-1 shadow-card">
        {abas.map((a) => {
          const ativa = a.exato
            ? caminho === a.href || (caminho.startsWith("/estoque/") && !abas.some((b) => !b.exato && caminho.startsWith(b.href)))
            : caminho.startsWith(a.href);
          const Icone = a.icone;
          return (
            <Link
              key={a.href}
              href={a.href}
              aria-current={ativa ? "page" : undefined}
              className={[
                "flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors duration-150",
                ativa
                  ? "bg-primary font-medium text-primary-foreground shadow-[0_6px_16px_-8px_hsl(243_100%_68%/0.8),inset_0_1px_0_hsl(0_0%_100%/0.2)]"
                  : "text-foreground/75 hover:bg-subtle hover:text-foreground",
              ].join(" ")}
            >
              <Icone className="size-4" strokeWidth={1.75} aria-hidden />
              {a.rotulo}
              {a.contador ? (
                <span
                  className={`rounded-full px-1.5 text-xs font-medium tabular-nums ${ativa ? "bg-white/20 text-primary-foreground" : "bg-warning-bg text-warning"}`}
                >
                  {a.contador}
                  <span className="sr-only"> pendentes</span>
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

// Seletor do estoque: variações (sem kits), com saldo total opcional.
export function SeletorVariacao({
  id = "seletor-variacao",
  rotulo = "Produto",
  aoEscolher,
  autoFocus,
  erro,
  ajuda,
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
  aoEnter?: (termo: string) => Promise<boolean>;
}) {
  return (
    <SeletorBusca
      id={id}
      rotulo={rotulo}
      buscar={buscarVariacoes}
      aoEscolher={aoEscolher}
      autoFocus={autoFocus}
      erro={erro}
      ajuda={ajuda}
      aoEnter={aoEnter}
      renderizar={(v) => (
        <>
          <span>
            <span className="block">{descreverVariacao(v)}</span>
            <span className="block text-xs text-muted-foreground">{[v.ean, v.codigo].filter(Boolean).join(" · ")}</span>
          </span>
          {mostrarSaldo && <span className="shrink-0 text-xs text-muted-foreground">Saldo {v.saldo}</span>}
        </>
      )}
    />
  );
}

const TODOS = "todos";

export function FiltrosEstoque({
  termo,
  marca,
  tipo,
  genero,
  situacao,
  marcas,
}: {
  termo: string;
  marca: string;
  tipo: string;
  genero: string;
  situacao: string;
  marcas: { id: string; nome: string }[];
}) {
  const [valores, setValores] = useState({ marca: marca || TODOS, tipo: tipo || TODOS, genero: genero || TODOS, situacao: situacao || TODOS });
  return (
    <FormularioFiltro action="/estoque" className="grid grid-cols-2 items-end gap-3 rounded-xl border bg-card px-4 py-3 shadow-card sm:flex sm:flex-wrap" role="search">
      <div className="col-span-2 space-y-1.5 sm:min-w-60 sm:flex-1">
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
          <SelectTrigger id="filtro-marca" className="h-9 w-40 max-sm:w-full">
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
          <SelectTrigger id="filtro-tipo" className="h-9 w-40 max-sm:w-full">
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
        <Label htmlFor="filtro-genero">Gênero</Label>
        <input type="hidden" name="genero" value={valores.genero === TODOS ? "" : valores.genero} />
        <Select value={valores.genero} onValueChange={(v) => setValores((s) => ({ ...s, genero: v }))}>
          <SelectTrigger id="filtro-genero" className="h-9 w-40 max-sm:w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos</SelectItem>
            {Object.entries(GENEROS).map(([codigo, nome]) => (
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
          <SelectTrigger id="filtro-situacao" className="h-9 w-44 max-sm:w-full">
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
      {(termo || marca || tipo || genero || situacao) && (
        <Button asChild variant="ghost" className="h-9">
          <Link href="/estoque">Limpar</Link>
        </Button>
      )}
    </FormularioFiltro>
  );
}
