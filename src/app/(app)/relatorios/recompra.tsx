"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Exportar, type PlanilhaExportar } from "@/components/relatorios/exportar";
import { Numeros } from "@/components/relatorios/grafico-barras";
import type { ColunaRelatorio } from "@/components/relatorios/tabela-relatorio";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarMoeda } from "@/lib/formatos";
import { descreverTamanho, type LinhaRecompra } from "@/lib/relatorios";

const SEM_FORNECEDOR = "Sem fornecedor";

const COLUNAS: ColunaRelatorio[] = [
  { chave: "produto", rotulo: "Produto", tipo: "texto" },
  { chave: "codigo", rotulo: "Código", tipo: "texto" },
  { chave: "saldo_loja", rotulo: "Na loja", tipo: "inteiro" },
  { chave: "saldo_outros", rotulo: "Outros locais", tipo: "inteiro" },
  { chave: "minimo", rotulo: "Mínimo", tipo: "inteiro" },
  { chave: "venda_dia", rotulo: "Venda por dia", tipo: "decimal" },
  { chave: "cobertura", rotulo: "Dura hoje (dias)", tipo: "inteiro" },
  { chave: "transferir", rotulo: "Transferir", tipo: "inteiro" },
  { chave: "comprar", rotulo: "Comprar", tipo: "inteiro" },
  { chave: "custo", rotulo: "Último custo", tipo: "moeda", dica: "Da última entrada; sem entrada, o custo médio" },
  { chave: "valor", rotulo: "Valor", tipo: "moeda" },
];

// Lista da Recompra, agrupada por fornecedor. A quantidade a comprar pode ser mudada antes de
// exportar ou copiar; o Excel sai com uma aba por fornecedor.
export function ListaRecompra({
  itens,
  loja,
  arquivo,
  cabecalho,
  cobertura,
  base,
}: {
  itens: LinhaRecompra[];
  loja: string;
  arquivo: string;
  cabecalho: string[];
  cobertura: number;
  base: number;
}) {
  const [comprar, setComprar] = useState<Record<string, string>>(() => Object.fromEntries(itens.map((i) => [i.variacao_id, String(i.comprar)])));
  const [copiado, setCopiado] = useState<string | null>(null);
  const qtd = (id: string) => {
    const v = Number(comprar[id]);
    return Number.isInteger(v) && v > 0 ? v : 0;
  };

  const grupos = useMemo(() => {
    const g = new Map<string, LinhaRecompra[]>();
    for (const i of itens) {
      const f = i.fornecedor?.trim() || SEM_FORNECEDOR;
      g.set(f, [...(g.get(f) ?? []), i]);
    }
    return [...g.entries()];
  }, [itens]);

  const unidades = itens.reduce((s, i) => s + qtd(i.variacao_id), 0);
  const valor = itens.reduce((s, i) => s + qtd(i.variacao_id) * (i.ultimo_custo ?? 0), 0);
  const produtos = itens.filter((i) => qtd(i.variacao_id) > 0).length;
  const transferencias = itens.filter((i) => i.transferir > 0).length;
  const semCusto = itens.some((i) => qtd(i.variacao_id) > 0 && i.ultimo_custo === null);

  const celulas = (i: LinhaRecompra) => ({
    produto: descreverTamanho(i),
    codigo: i.codigo,
    saldo_loja: i.saldo_loja,
    saldo_outros: i.saldo_outros,
    minimo: i.minimo,
    venda_dia: i.venda_dia,
    cobertura: i.cobertura_atual,
    transferir: i.transferir,
    comprar: qtd(i.variacao_id),
    custo: i.ultimo_custo,
    valor: i.ultimo_custo === null ? null : qtd(i.variacao_id) * i.ultimo_custo,
  });
  const planilhas: PlanilhaExportar[] = grupos.map(([f, lista]) => ({
    nome: f,
    colunas: COLUNAS,
    linhas: lista.map((i) => ({ id: i.variacao_id, celulas: celulas(i) })),
  }));

  // Texto para colar no WhatsApp do fornecedor: só o que vai ser comprado.
  function texto(fornecedor: string, lista: LinhaRecompra[]) {
    const linhas = lista.filter((i) => qtd(i.variacao_id) > 0).map((i) => `- ${qtd(i.variacao_id)} × ${descreverTamanho(i)} (cód. ${i.codigo})`);
    return [`Pedido${loja ? ` da ${loja}` : ""}${fornecedor === SEM_FORNECEDOR ? "" : ` para ${fornecedor}`}:`, ...linhas].join("\n");
  }
  async function copiar(fornecedor: string, lista: LinhaRecompra[]) {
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
      <Numeros
        itens={[
          { rotulo: "Produtos para comprar", valor: String(produtos) },
          { rotulo: "Unidades", valor: unidades.toLocaleString("pt-BR") },
          { rotulo: "Valor estimado", valor: formatarMoeda(valor), nota: semCusto ? "alguns sem último custo" : "pelo último custo" },
          { rotulo: "Transferências sugeridas", valor: String(transferencias), nota: transferencias ? "do depósito para a loja" : undefined },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Cobre {cobertura} dias pela venda média dos últimos {base} dias, e ainda fica no mínimo. Mude a quantidade antes de exportar.
        </p>
        <Exportar arquivo={arquivo} cabecalho={cabecalho} planilhas={planilhas} />
      </div>
      {grupos.map(([fornecedor, lista]) => {
        const custo = lista.reduce((s, i) => s + qtd(i.variacao_id) * (i.ultimo_custo ?? 0), 0);
        const algo = lista.some((i) => qtd(i.variacao_id) > 0);
        return (
          <section key={fornecedor} className="space-y-2 rounded-lg border bg-card p-4 break-inside-avoid print:border-0 print:p-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-base font-medium">{fornecedor}</h2>
                {custo > 0 && <p className="text-xs text-muted-foreground">Estimativa pelo último custo: {formatarMoeda(custo)}</p>}
              </div>
              <Button variant="outline" size="sm" className="print:hidden" disabled={!algo} onClick={() => copiar(fornecedor, lista)}>
                {copiado === fornecedor ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copiado === fornecedor ? "Copiado" : "Copiar texto"}
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-right">Na loja</TableHead>
                  <TableHead className="text-right">Outros locais</TableHead>
                  <TableHead className="text-right">Mínimo</TableHead>
                  <TableHead className="text-right">Venda/dia</TableHead>
                  <TableHead className="text-right">Dura hoje</TableHead>
                  <TableHead>Transferir</TableHead>
                  <TableHead className="w-24">Comprar</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lista.map((i) => {
                  const campo = `comprar-${i.variacao_id}`;
                  return (
                    <TableRow key={i.variacao_id} className="break-inside-avoid">
                      <TableCell className="whitespace-normal">
                        <Link href={`/estoque/${i.variacao_id}`} className="hover:underline">
                          {descreverTamanho(i)}
                        </Link>
                        {i.abaixo_minimo && (
                          <Badge variant="outline" className="ml-2 border-warning/40 bg-warning-bg text-warning">
                            abaixo do mínimo
                          </Badge>
                        )}
                        <span className="block text-xs text-muted-foreground">
                          cód. {i.codigo}
                          {i.ultimo_custo !== null && ` · último custo ${formatarMoeda(i.ultimo_custo)}`}
                        </span>
                      </TableCell>
                      <TableCell className={i.saldo_loja < 0 ? "text-right text-destructive tabular-nums" : "text-right tabular-nums"}>{i.saldo_loja}</TableCell>
                      <TableCell className="text-right tabular-nums">{i.saldo_outros}</TableCell>
                      <TableCell className="text-right tabular-nums">{i.minimo}</TableCell>
                      <TableCell className="text-right tabular-nums">{i.venda_dia.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</TableCell>
                      <TableCell className="text-right tabular-nums">{i.cobertura_atual === null ? "—" : `${i.cobertura_atual} dias`}</TableCell>
                      <TableCell className="text-sm whitespace-normal">{i.transferir > 0 ? `${i.transferir} do depósito` : "—"}</TableCell>
                      <TableCell>
                        <label htmlFor={campo} className="sr-only">
                          Comprar de {descreverTamanho(i)}
                        </label>
                        <Input
                          id={campo}
                          inputMode="numeric"
                          className="h-8 w-20 text-right print:hidden"
                          value={comprar[i.variacao_id] ?? ""}
                          onChange={(e) => setComprar((c) => ({ ...c, [i.variacao_id]: e.target.value.replace(/\D/g, "").slice(0, 5) }))}
                        />
                        <span className="hidden tabular-nums print:inline">{qtd(i.variacao_id)}</span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{i.ultimo_custo === null ? "—" : formatarMoeda(qtd(i.variacao_id) * i.ultimo_custo)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </section>
        );
      })}
    </div>
  );
}
