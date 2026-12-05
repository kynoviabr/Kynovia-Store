"use client";

import { useState } from "react";
import { ChevronDown, Download, FileDown, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ColunaRelatorio, LinhaRelatorio, Valor } from "./tabela-relatorio";

// Exportar (M8): Excel (.xlsx de verdade, gerado no navegador) e PDF pela impressão A4 do navegador.
// No Excel, produto com vários tamanhos sai uma linha por tamanho, para a coluna poder ser somada.

export type PlanilhaExportar = { nome: string; colunas: ColunaRelatorio[]; linhas: LinhaRelatorio[] };

type Celula = { value: string | number | Date | null; type?: typeof String | typeof Number | typeof Date; format?: string; fontWeight?: "bold" };

function celula(v: Valor, tipo: ColunaRelatorio["tipo"]): Celula {
  if (v === null || v === undefined || v === "") return { value: null };
  switch (tipo) {
    case "moeda":
      return typeof v === "number" ? { value: v, type: Number, format: '"R$" #,##0.00' } : { value: String(v), type: String };
    case "pct":
      return typeof v === "number" ? { value: v / 100, type: Number, format: "0.0%" } : { value: String(v), type: String };
    case "inteiro":
      return typeof v === "number" ? { value: v, type: Number, format: "#,##0" } : { value: String(v), type: String };
    case "decimal":
      return typeof v === "number" ? { value: v, type: Number, format: "#,##0.00" } : { value: String(v), type: String };
    case "data": {
      const d = new Date(String(v).length === 10 ? `${v}T12:00:00Z` : String(v));
      return Number.isNaN(d.getTime()) ? { value: String(v), type: String } : { value: d, type: Date, format: "dd/mm/yyyy" };
    }
    default:
      return { value: String(v), type: String };
  }
}

function folhas(linhas: LinhaRelatorio[], primeira: string) {
  const saida: LinhaRelatorio[] = [];
  for (const l of linhas) {
    if ((l.filhos?.length ?? 0) > 1)
      for (const f of l.filhos!) saida.push({ ...f, celulas: { ...f.celulas, [primeira]: `${l.celulas[primeira]} · ${f.celulas[primeira]}` } });
    else saida.push(l);
  }
  return saida;
}

function montarDados(p: PlanilhaExportar, cabecalho: string[]) {
  const primeira = p.colunas[0].chave;
  const dados: Celula[][] = cabecalho.map((t, i) => [{ value: t, type: String, fontWeight: i === 0 ? "bold" : undefined }]);
  dados.push([]);
  dados.push(p.colunas.map((c) => ({ value: c.rotulo, type: String, fontWeight: "bold" })));
  for (const l of folhas(p.linhas, primeira)) dados.push(p.colunas.map((c) => celula(l.celulas[c.chave], c.tipo)));
  return dados;
}

export function Exportar({
  arquivo,
  cabecalho,
  planilhas,
}: {
  arquivo: string;
  // Linhas de topo do Excel: relatório, loja, período, filtros e data da geração.
  cabecalho: string[];
  planilhas: PlanilhaExportar[];
}) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const vazio = planilhas.every((p) => !p.linhas.length);

  async function excel() {
    setGerando(true);
    setErro(null);
    try {
      const { default: escrever } = await import("write-excel-file/browser");
      const larguras = (p: PlanilhaExportar) => p.colunas.map((c, i) => ({ width: i === 0 ? 42 : c.tipo === "texto" ? 22 : 14 }));
      const folhasExcel = planilhas.map((p) => ({
        data: montarDados(p, cabecalho) as never,
        sheet: p.nome.slice(0, 31).replace(/[\\/?*[\]:]/g, " "),
        columns: larguras(p),
      }));
      if (folhasExcel.length === 1) await escrever(folhasExcel[0].data, { sheet: folhasExcel[0].sheet, columns: folhasExcel[0].columns }).toFile(`${arquivo}.xlsx`);
      else await escrever(folhasExcel).toFile(`${arquivo}.xlsx`);
    } catch {
      setErro("Não foi possível gerar o Excel. Tente de novo.");
    } finally {
      setGerando(false);
    }
  }

  function pdf() {
    // O navegador usa o título da página como nome do arquivo ao salvar em PDF.
    const titulo = document.title;
    document.title = arquivo;
    window.print();
    document.title = titulo;
  }

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={vazio || gerando} className="bg-card">
            {gerando ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
            {gerando ? "Gerando…" : "Exportar"}
            {!gerando && <ChevronDown className="-mr-0.5 opacity-60" aria-hidden />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem onSelect={excel}>
            <FileSpreadsheet aria-hidden />
            <span className="flex flex-col">
              <span>Planilha do Excel</span>
              <span className="text-xs text-muted-foreground">Para editar e somar</span>
            </span>
          </DropdownMenuItem>
          {/* Espera o menu fechar para ele não sair na impressão. */}
          <DropdownMenuItem onSelect={() => setTimeout(pdf, 200)}>
            <FileDown aria-hidden />
            <span className="flex flex-col">
              <span>PDF para imprimir</span>
              <span className="text-xs text-muted-foreground">Escolha “Salvar como PDF”</span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {erro && (
        <span role="alert" className="text-xs text-destructive">
          {erro}
        </span>
      )}
    </div>
  );
}
