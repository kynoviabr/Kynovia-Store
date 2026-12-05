"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GENEROS, TIPOS } from "@/lib/catalogo";
import { FormularioFiltro } from "@/components/formulario-filtro";

const TODOS = "todos";

export const PERIODOS = {
  hoje: "Hoje",
  "7d": "Últimos 7 dias",
  "30d": "Últimos 30 dias",
  "90d": "Últimos 90 dias",
  mes: "Mês atual",
  mes_anterior: "Mês anterior",
  datas: "Escolher datas",
} as const;

export type ValoresFiltro = {
  aba: string;
  periodo: string;
  de: string;
  ate: string;
  tipo: string;
  marca: string;
  genero: string;
  ordem?: string;
  classe?: string;
  metrica?: string;
  sentido?: string;
  dias?: string;
  produto?: string;
  fornecedor?: string;
  local?: string;
  agrupar?: string;
  cobertura?: string;
  base?: string;
};

export type ChaveExtra = "ordem" | "classe" | "metrica" | "sentido" | "dias" | "agrupar" | "cobertura" | "base";

type Opcoes = Record<string, string>;

// Filtros dos relatórios: numa linha só, num formulário GET, para a visão ficar no endereço da página.
export function FiltrosRelatorio({
  valores,
  marcas,
  hoje,
  usaPeriodo = true,
  extras = [],
  produtoNome,
  fornecedores,
  locais,
}: {
  valores: ValoresFiltro;
  marcas: { id: string; nome: string }[];
  hoje: string;
  usaPeriodo?: boolean;
  extras?: { chave: ChaveExtra; rotulo: string; opcoes: Opcoes; todos?: string }[];
  produtoNome?: string | null;
  // Só nos relatórios de estoque.
  fornecedores?: string[];
  locais?: { id: string; nome: string }[];
}) {
  const [v, setV] = useState<Record<string, string>>({
    periodo: valores.periodo,
    tipo: valores.tipo || TODOS,
    marca: valores.marca || TODOS,
    genero: valores.genero || TODOS,
    ordem: valores.ordem ?? "",
    classe: valores.classe || TODOS,
    metrica: valores.metrica ?? "",
    sentido: valores.sentido ?? "",
    dias: valores.dias ?? "",
    agrupar: valores.agrupar ?? "",
    cobertura: valores.cobertura ?? "",
    base: valores.base ?? "",
    fornecedor: valores.fornecedor || TODOS,
    local: valores.local || TODOS,
  });

  const lista = (chave: string, rotulo: string, opcoes: Opcoes, todos?: string, largura = "w-40") => (
    <div className="space-y-1.5" key={chave}>
      <Label htmlFor={`filtro-${chave}`}>{rotulo}</Label>
      <input type="hidden" name={chave} value={v[chave] === TODOS ? "" : v[chave]} />
      <Select value={v[chave]} onValueChange={(x) => setV((s) => ({ ...s, [chave]: x }))}>
        <SelectTrigger id={`filtro-${chave}`} className={`h-9 ${largura} max-sm:w-full`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {todos && <SelectItem value={TODOS}>{todos}</SelectItem>}
          {Object.entries(opcoes).map(([k, nome]) => (
            <SelectItem key={k} value={k}>
              {nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <FormularioFiltro action="/relatorios" className="grid grid-cols-2 items-end gap-3 rounded-xl sm:flex sm:flex-wrap border bg-card px-4 py-3 shadow-card print:hidden" role="search">
      <input type="hidden" name="aba" value={valores.aba} />
      {valores.produto && <input type="hidden" name="produto" value={valores.produto} />}
      {usaPeriodo && lista("periodo", "Período", PERIODOS, undefined, "w-44")}
      {usaPeriodo && v.periodo === "datas" && (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="de">De</Label>
            <Input id="de" name="de" type="date" defaultValue={valores.de} max={hoje} className="h-9 max-sm:w-full" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ate">Até</Label>
            <Input id="ate" name="ate" type="date" defaultValue={valores.ate} max={hoje} className="h-9 max-sm:w-full" required />
          </div>
        </>
      )}
      {extras.map((e) => lista(e.chave, e.rotulo, e.opcoes, e.todos, "w-40"))}
      {valores.aba !== "juntos" && (
        <>
          {lista("tipo", "Tipo", { ...TIPOS, kit: "Kit" }, "Todos")}
          {lista("marca", "Marca", Object.fromEntries(marcas.map((m) => [m.id, m.nome])), "Todas", "w-44")}
          {lista("genero", "Gênero", GENEROS, "Todos", "w-36")}
        </>
      )}
      {fornecedores && fornecedores.length > 0 && lista("fornecedor", "Fornecedor", Object.fromEntries(fornecedores.map((f) => [f, f])), "Todos", "w-44")}
      {locais && locais.length > 1 && lista("local", "Local", Object.fromEntries(locais.map((l) => [l.id, l.nome])), "Todos", "w-36")}
      <Button type="submit" variant="outline" className="h-9">
        Ver
      </Button>
      {valores.produto && (
        <Button asChild variant="ghost" className="h-9">
          <Link href={`/relatorios?aba=juntos&periodo=${valores.periodo}`}>
            Tirar o filtro{produtoNome ? ` de ${produtoNome}` : ""}
          </Link>
        </Button>
      )}
    </FormularioFiltro>
  );
}
