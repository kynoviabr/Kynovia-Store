// Leitura de planilha no navegador (.csv ou .xlsx) e download de CSV.
// Usado pela carga do catálogo (M2) e pela contagem inicial e entrada do estoque (M3).

// Cabeçalho para comparação: sem acento, minúsculo, com "_" no lugar de espaços.
export function chaveColuna(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

export function celulaParaTexto(valor: unknown) {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "boolean") return valor ? "sim" : "não";
  if (valor instanceof Date) return "";
  return String(valor).trim();
}

export async function lerArquivo(arquivo: File): Promise<unknown[][]> {
  if (/\.csv$/i.test(arquivo.name) || arquivo.type === "text/csv") {
    const { default: Papa } = await import("papaparse");
    const texto = await arquivo.text();
    const resultado = Papa.parse<string[]>(texto.replace(/^﻿/, ""), { skipEmptyLines: false });
    return resultado.data;
  }
  const { readSheet } = await import("read-excel-file/browser");
  return (await readSheet(arquivo)) as unknown[][];
}

// Acha o cabeçalho (primeira linha não vazia) e devolve as colunas reconhecidas
// e as linhas de dados com o número da linha no arquivo.
export function lerTabela<C extends string>(
  dados: unknown[][],
  colunas: readonly C[],
  apelidos: Record<string, C> = {},
): { cabecalho: (C | undefined)[]; linhas: { linha: number; valores: Record<C, string> }[] } | null {
  const indice = dados.findIndex((l) => l.some((c) => celulaParaTexto(c)));
  if (indice < 0) return null;
  const cabecalho = dados[indice].map((c) => {
    const k = chaveColuna(celulaParaTexto(c));
    return (colunas as readonly string[]).includes(k) ? (k as C) : apelidos[k];
  });
  const linhas: { linha: number; valores: Record<C, string> }[] = [];
  dados.slice(indice + 1).forEach((celulas, i) => {
    if (!celulas.some((c) => celulaParaTexto(c))) return;
    const valores = Object.fromEntries(colunas.map((c) => [c, ""])) as Record<C, string>;
    cabecalho.forEach((coluna, j) => {
      if (coluna) valores[coluna] = celulaParaTexto(celulas[j]);
    });
    linhas.push({ linha: indice + i + 2, valores });
  });
  return { cabecalho, linhas };
}

// CSV com ponto e vírgula e BOM, que o Excel em português abre direto.
export function baixarCsv(nomeArquivo: string, cabecalho: string[], linhas: string[][]) {
  const escapar = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const corpo = [cabecalho, ...linhas].map((l) => l.map(escapar).join(";")).join("\n");
  const url = URL.createObjectURL(new Blob(["﻿" + corpo], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  a.click();
  URL.revokeObjectURL(url);
}
