"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { BaixarPlanilha } from "@/components/baixar-planilha";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { descreverVariacao } from "@/lib/estoque";
import { formatarMoeda } from "@/lib/formatos";
import type { Reposicao } from "@/lib/painel";

const SEM_FORNECEDOR = "Sem fornecedor";
const num = (v: number) => v.toFixed(2).replace(".", ",");

// Lista agrupada por fornecedor. A quantidade a comprar pode ser mudada antes de baixar ou copiar.
export function ListaReposicao({ itens, loja }: { itens: Reposicao[]; loja: string }) {
  const [comprar, setComprar] = useState<Record<string, string>>(() =>
    Object.fromEntries(itens.map((i) => [i.variacao_id, String(i.comprar)])),
  );
  const [copiado, setCopiado] = useState<string | null>(null);
  const qtd = (id: string) => {
    const v = Number(comprar[id]);
    return Number.isInteger(v) && v > 0 ? v : 0;
  };

  const grupos = new Map<string, Reposicao[]>();
  for (const i of itens) {
    const f = i.fornecedor?.trim() || SEM_FORNECEDOR;
    grupos.set(f, [...(grupos.get(f) ?? []), i]);
  }

  // Texto para colar no WhatsApp do fornecedor: só o que vai ser comprado.
  function texto(fornecedor: string, lista: Reposicao[]) {
    const linhas = lista.filter((i) => qtd(i.variacao_id) > 0).map((i) => `- ${qtd(i.variacao_id)} × ${descreverVariacao(i)} (cód. ${i.codigo})`);
    return [`Pedido${loja ? ` da ${loja}` : ""}${fornecedor === SEM_FORNECEDOR ? "" : ` para ${fornecedor}`}:`, ...linhas].join("\n");
  }

  async function copiar(fornecedor: string, lista: Reposicao[]) {
    try {
      await navigator.clipboard.writeText(texto(fornecedor, lista));
      setCopiado(fornecedor);
      setTimeout(() => setCopiado((c) => (c === fornecedor ? null : c)), 2000);
    } catch {
      setCopiado(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <BaixarPlanilha
          nome="reposicao.csv"
          cabecalho={["Fornecedor", "Produto", "Código", "Saldo na loja", "Outros locais", "Mínimo", "Vendidos em 30 dias", "Transferir", "Comprar", "Último custo"]}
          linhas={itens.map((i) => [
            i.fornecedor?.trim() || SEM_FORNECEDOR,
            descreverVariacao(i),
            i.codigo,
            String(i.saldo_loja),
            String(i.saldo_outros),
            String(i.minimo),
            String(i.vendidos),
            String(i.transferir),
            String(qtd(i.variacao_id)),
            i.ultimo_custo === null ? "" : num(i.ultimo_custo),
          ])}
        />
      </div>
      {[...grupos.entries()].map(([fornecedor, lista]) => {
        const custo = lista.reduce((s, i) => s + qtd(i.variacao_id) * (i.ultimo_custo ?? 0), 0);
        const algo = lista.some((i) => qtd(i.variacao_id) > 0);
        return (
          <Card key={fornecedor} className="shadow-card">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="font-heading">{fornecedor}</CardTitle>
                {custo > 0 && <p className="text-xs text-muted-foreground">Estimativa pelo último custo: {formatarMoeda(custo)}</p>}
              </div>
              <Button variant="outline" size="sm" disabled={!algo} onClick={() => copiar(fornecedor, lista)}>
                {copiado === fornecedor ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copiado === fornecedor ? "Copiado" : "Copiar texto"}
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead className="text-right">Na loja</TableHead>
                    <TableHead className="text-right">Mínimo</TableHead>
                    <TableHead className="text-right">Vendidos em 30 dias</TableHead>
                    <TableHead>Transferir</TableHead>
                    <TableHead className="w-28">Comprar</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lista.map((i) => {
                    const campo = `comprar-${i.variacao_id}`;
                    return (
                      <TableRow key={i.variacao_id}>
                        <TableCell className="whitespace-normal">
                          <Link href={`/estoque/${i.variacao_id}`} className="hover:underline">
                            {descreverVariacao(i)}
                          </Link>
                          {i.abaixo_minimo && (
                            <Badge variant="outline" className="ml-2 border-warning/40 bg-warning-bg text-warning">
                              abaixo do mínimo
                            </Badge>
                          )}
                          {i.ultimo_custo !== null && <span className="block text-xs text-muted-foreground">Último custo: {formatarMoeda(i.ultimo_custo)}</span>}
                        </TableCell>
                        <TableCell className={i.saldo_loja < 0 ? "text-right text-destructive tabular-nums" : "text-right tabular-nums"}>{i.saldo_loja}</TableCell>
                        <TableCell className="text-right tabular-nums">{i.minimo}</TableCell>
                        <TableCell className="text-right tabular-nums">{i.vendidos}</TableCell>
                        <TableCell className="whitespace-normal text-sm">
                          {i.transferir > 0 ? `${i.transferir} de outro local (há ${i.saldo_outros})` : "—"}
                        </TableCell>
                        <TableCell>
                          <label htmlFor={campo} className="sr-only">
                            Comprar de {descreverVariacao(i)}
                          </label>
                          <Input
                            id={campo}
                            inputMode="numeric"
                            className="h-8 w-20 text-right"
                            value={comprar[i.variacao_id] ?? ""}
                            onChange={(e) => setComprar((c) => ({ ...c, [i.variacao_id]: e.target.value.replace(/\D/g, "").slice(0, 5) }))}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
