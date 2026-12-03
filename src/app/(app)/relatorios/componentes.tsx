"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TIPOS } from "@/lib/catalogo";

const TODOS = "todos";

export const PERIODOS = {
  hoje: "Hoje",
  "7d": "Últimos 7 dias",
  mes: "Mês atual",
  mes_anterior: "Mês anterior",
  datas: "Escolher datas",
} as const;

// Filtros de Ranking e Margem: período, tipo, marca e ordem. Vão na URL (formulário GET).
export function FiltrosVendas({
  aba,
  periodo,
  de,
  ate,
  tipo,
  marca,
  ordem,
  marcas,
  hoje,
}: {
  aba: string;
  periodo: string;
  de: string;
  ate: string;
  tipo: string;
  marca: string;
  ordem: string;
  marcas: { id: string; nome: string }[];
  hoje: string;
}) {
  const [v, setV] = useState({ periodo, tipo: tipo || TODOS, marca: marca || TODOS, ordem });
  return (
    <form action="/relatorios" className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="aba" value={aba} />
      <div className="space-y-1.5">
        <Label htmlFor="filtro-periodo">Período</Label>
        <input type="hidden" name="periodo" value={v.periodo} />
        <Select value={v.periodo} onValueChange={(x) => setV((s) => ({ ...s, periodo: x }))}>
          <SelectTrigger id="filtro-periodo" className="h-9 w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(PERIODOS).map(([k, nome]) => (
              <SelectItem key={k} value={k}>
                {nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {v.periodo === "datas" && (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="de">De</Label>
            <Input id="de" name="de" type="date" defaultValue={de} max={hoje} className="h-9" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ate">Até</Label>
            <Input id="ate" name="ate" type="date" defaultValue={ate} max={hoje} className="h-9" required />
          </div>
        </>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="filtro-tipo">Tipo</Label>
        <input type="hidden" name="tipo" value={v.tipo === TODOS ? "" : v.tipo} />
        <Select value={v.tipo} onValueChange={(x) => setV((s) => ({ ...s, tipo: x }))}>
          <SelectTrigger id="filtro-tipo" className="h-9 w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos</SelectItem>
            {Object.entries(TIPOS).map(([k, nome]) => (
              <SelectItem key={k} value={k}>
                {nome}
              </SelectItem>
            ))}
            <SelectItem value="kit">Kit</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filtro-marca">Marca</Label>
        <input type="hidden" name="marca" value={v.marca === TODOS ? "" : v.marca} />
        <Select value={v.marca} onValueChange={(x) => setV((s) => ({ ...s, marca: x }))}>
          <SelectTrigger id="filtro-marca" className="h-9 w-44">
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
      {aba === "ranking" && (
        <div className="space-y-1.5">
          <Label htmlFor="filtro-ordem">Ordenar por</Label>
          <input type="hidden" name="ordem" value={v.ordem} />
          <Select value={v.ordem} onValueChange={(x) => setV((s) => ({ ...s, ordem: x }))}>
            <SelectTrigger id="filtro-ordem" className="h-9 w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="valor">Valor</SelectItem>
              <SelectItem value="quantidade">Quantidade</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      <Button type="submit" variant="outline" className="h-9">
        Ver
      </Button>
    </form>
  );
}

// Escolha dos dias sem venda em Produtos parados.
export function FiltroDias({ dias }: { dias: number }) {
  const [v, setV] = useState(String(dias));
  return (
    <form action="/relatorios" className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="aba" value="parados" />
      <div className="space-y-1.5">
        <Label htmlFor="filtro-dias">Sem venda há</Label>
        <input type="hidden" name="dias" value={v} />
        <Select value={v} onValueChange={setV}>
          <SelectTrigger id="filtro-dias" className="h-9 w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {["30", "60", "90"].map((d) => (
              <SelectItem key={d} value={d}>
                {d} dias
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" variant="outline" className="h-9">
        Ver
      </Button>
    </form>
  );
}
