"use client";

import { useState } from "react";
import { FileDown, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
      <Button variant="outline" size="sm" disabled={vazio || gerando} onClick={excel}>
        {gerando ? <Loader2 className="animate-spin" aria-hidden /> : <FileSpreadsheet aria-hidden />}
        {gerando ? "Gerando…" : "Excel"}
      </Button>
      <Button variant="outline" size="sm" disabled={vazio} onClick={pdf} title="Abre a impressão: escolha “Salvar como PDF”">
        <FileDown aria-hidden />
        PDF
      </Button>
      {erro && (
        <span role="alert" className="text-xs text-destructive">
          {erro}
        </span>
      )}
    </div>
  );
}
