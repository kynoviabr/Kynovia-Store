"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { SeletorBusca } from "@/components/seletor-busca";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TIPOS } from "@/lib/catalogo";
import { descreverVariacao, SITUACOES_ESTOQUE, type VariacaoEncontrada } from "@/lib/estoque";
import { buscarVariacoes } from "./actions";
import { FormularioFiltro } from "@/components/formulario-filtro";

// Abas do estoque. O caixa vê só Estoque e Perdas.
export function AbasEstoque({ papel, pendentes }: { papel: string; pendentes: number }) {
  const caminho = usePathname();
  const abas = [
    { href: "/estoque", rotulo: "Saldos", exato: true },
    { href: "/estoque/entradas", rotulo: "Entradas", gestao: true },
    { href: "/estoque/contagens", rotulo: "Contagens" },
    { href: "/estoque/perdas", rotulo: "Perdas", contador: pendentes },
    { href: "/relatorios?aba=recompra", rotulo: "Recompra", gestao: true },
    { href: "/configuracoes/locais", rotulo: "Locais", dono: true },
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
    <FormularioFiltro action="/estoque" className="flex flex-wrap items-end gap-3" role="search">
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
    </FormularioFiltro>
  );
}
