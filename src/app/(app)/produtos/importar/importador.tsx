"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { MensagemFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TabelaErros } from "@/components/tabela-erros";
import {
  COLUNAS_PLANILHA,
  LIMITE_LINHAS,
  normalizarConcentracao,
  normalizarGenero,
  normalizarTipo,
  type LinhaPlanilha,
} from "@/lib/catalogo";
import { baixarCsv, celulaParaTexto, chaveColuna, lerArquivo } from "@/lib/planilha";
import { importarPlanilha, type ResultadoImportacao } from "../actions";

type Coluna = (typeof COLUNAS_PLANILHA)[number];

// Cabeçalhos aceitos, além do nome exato da coluna do modelo.
const APELIDOS: Record<string, Coluna> = {
  preco: "preco_venda",
  preco_de_venda: "preco_venda",
  valor: "preco_venda",
  codigo_interno: "codigo",
  sku: "codigo",
  codigo_de_barras: "ean",
  gtin: "ean",
  produto: "nome",
  nome_do_produto: "nome",
  categoria: "tipo",
};

// Converte as linhas da planilha no formato que o banco valida.
function montarLinhas(dados: unknown[][]): { linhas?: LinhaPlanilha[]; erro?: string } {
  const indiceCabecalho = dados.findIndex((l) => l.some((c) => celulaParaTexto(c)));
  if (indiceCabecalho < 0) return { erro: "O arquivo está vazio." };
  const cabecalho = dados[indiceCabecalho].map((c) => {
    const k = chaveColuna(celulaParaTexto(c));
    return (COLUNAS_PLANILHA as readonly string[]).includes(k) ? (k as Coluna) : APELIDOS[k];
  });
  const faltando = (["nome", "tipo", "preco_venda"] as Coluna[]).filter((c) => !cabecalho.includes(c));
  if (faltando.length) {
    return { erro: `Faltam colunas obrigatórias: ${faltando.join(", ")}. Use o modelo para conferir os nomes.` };
  }

  const linhas: LinhaPlanilha[] = [];
  dados.slice(indiceCabecalho + 1).forEach((celulas, i) => {
    if (!celulas.some((c) => celulaParaTexto(c))) return;
    const linha = { linha: 0, ...Object.fromEntries(COLUNAS_PLANILHA.map((c) => [c, ""])) } as unknown as LinhaPlanilha;
    linha.linha = indiceCabecalho + i + 2;
    cabecalho.forEach((coluna, j) => {
      if (coluna) linha[coluna] = celulaParaTexto(celulas[j]);
    });
    linha.tipo = normalizarTipo(linha.tipo);
    linha.concentracao = normalizarConcentracao(linha.concentracao);
    linha.genero = normalizarGenero(linha.genero);
    linhas.push(linha);
  });
  if (!linhas.length) return { erro: "O arquivo não tem linhas de produto abaixo do cabeçalho." };
  if (linhas.length > LIMITE_LINHAS) return { erro: `O arquivo tem ${linhas.length} linhas. O limite é 2.000: divida em partes.` };
  return { linhas };
}

// Planilha com as linhas que deram erro, para corrigir e reenviar.
function baixarErros(linhas: LinhaPlanilha[], erros: ResultadoImportacao["erros"]) {
  const porLinha = new Map(erros.map((e) => [e.linha, e.mensagem]));
  baixarCsv(
    "linhas-com-erro.csv",
    [...COLUNAS_PLANILHA, "erro"],
    linhas.filter((l) => porLinha.has(l.linha)).map((l) => [...COLUNAS_PLANILHA.map((c) => l[c]), porLinha.get(l.linha) ?? ""]),
  );
}

function Resumo({ r, gravado }: { r: ResultadoImportacao; gravado: boolean }) {
  const itens = [
    { rotulo: gravado ? "Produtos criados" : "Produtos novos", valor: r.produtos_novos },
    { rotulo: gravado ? "Volumes criados" : "Volumes novos", valor: r.variacoes_novas },
    { rotulo: gravado ? "Volumes atualizados" : "Volumes a atualizar", valor: r.variacoes_atualizadas },
    { rotulo: "Linhas com erro", valor: r.erros.length },
  ];
  return (
    <dl className="grid gap-3 sm:grid-cols-4">
      {itens.map((i) => (
        <div key={i.rotulo} className="rounded-lg border bg-subtle/40 px-3.5 py-2.5">
          <dt className="text-xs font-medium text-muted-foreground">{i.rotulo}</dt>
          <dd className="font-heading text-xl font-medium tracking-tight tabular-nums">{i.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Importador() {
  const [arquivo, setArquivo] = useState<string>("");
  const [linhas, setLinhas] = useState<LinhaPlanilha[] | null>(null);
  const [previa, setPrevia] = useState<ResultadoImportacao | null>(null);
  const [final, setFinal] = useState<ResultadoImportacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [lendo, setLendo] = useState(false);
  const [enviando, iniciar] = useTransition();

  async function escolher(f: File) {
    setErro(null);
    setPrevia(null);
    setFinal(null);
    setLinhas(null);
    setArquivo(f.name);
    if (f.size > 3 * 1024 * 1024) return setErro("O arquivo precisa ter até 3 MB.");
    setLendo(true);
    try {
      const montado = montarLinhas(await lerArquivo(f));
      if (montado.erro) return setErro(montado.erro);
      setLinhas(montado.linhas!);
      iniciar(async () => {
        const resposta = await importarPlanilha(montado.linhas!, false, f.name);
        if (resposta.erro) setErro(resposta.erro);
        else setPrevia(resposta.resultado!);
      });
    } catch {
      setErro("Não foi possível ler o arquivo. Use .xlsx ou .csv, como o modelo.");
    } finally {
      setLendo(false);
    }
  }

  function confirmar() {
    if (!linhas) return;
    iniciar(async () => {
      const resposta = await importarPlanilha(linhas, true, arquivo);
      if (resposta.erro) setErro(resposta.erro);
      else setFinal(resposta.resultado!);
    });
  }

  const validas = previa ? previa.variacoes_novas + previa.variacoes_atualizadas : 0;

  return (
    <div className="space-y-6">
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">1. Enviar o arquivo</CardTitle>
          <CardDescription>
            Uma linha por volume. Linhas com a mesma marca, nome e concentração viram um produto com vários volumes. Se o
            EAN ou o código já existe, o volume é atualizado em vez de duplicado.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild variant="outline">
              <a href="/modelo-produtos.csv" download>
                <Download aria-hidden />
                Baixar modelo
              </a>
            </Button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 has-disabled:pointer-events-none has-disabled:opacity-50">
              {lendo || (enviando && !previa) ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
              Escolher arquivo
              <input
                type="file"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="sr-only"
                disabled={lendo || enviando}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) escolher(f);
                }}
              />
            </label>
            {arquivo && (
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <FileSpreadsheet className="size-4" aria-hidden />
                {arquivo}
              </span>
            )}
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            <li>Obrigatórios: nome, tipo e preço de venda. Até 2.000 linhas por arquivo.</li>
            <li>Tipo: perfume, cosmético, cuidados com o corpo, acessório ou outro.</li>
            <li>Preço e custo aceitam vírgula: 129,90. Ativo: sim ou não (vazio vale sim).</li>
            <li>No Excel, deixe a coluna de EAN como texto, para não perder zeros nem dígitos.</li>
          </ul>
          {erro && <MensagemFormulario estado={{ erro }} />}
        </CardContent>
      </Card>

      {previa && !final && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading">2. Prévia</CardTitle>
            <CardDescription>Nada foi gravado ainda. Confira e confirme.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Resumo r={previa} gravado={false} />
            {previa.erros.length > 0 && (
              <>
                <p className="flex items-center gap-2 text-sm text-warning">
                  <AlertCircle className="size-4" aria-hidden />
                  As linhas com erro não serão gravadas. Corrija e envie de novo depois.
                </p>
                <TabelaErros erros={previa.erros} />
              </>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
              {previa.erros.length > 0 && (
                <Button variant="outline" onClick={() => baixarErros(linhas ?? [], previa.erros)}>
                  <Download aria-hidden />
                  Baixar linhas com erro
                </Button>
              )}
              <Button onClick={confirmar} disabled={enviando || validas === 0}>
                {enviando && <Loader2 className="animate-spin" aria-hidden />}
                {validas === 0 ? "Nenhuma linha válida" : `3. Confirmar e gravar ${validas} ${validas === 1 ? "linha" : "linhas"}`}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {final && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-heading">
              <CheckCircle2 className="size-5 text-success" aria-hidden />
              Importação concluída
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Resumo r={final} gravado />
            {final.erros.length > 0 && <TabelaErros erros={final.erros} />}
            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
              {final.erros.length > 0 && (
                <Button variant="outline" onClick={() => baixarErros(linhas ?? [], final.erros)}>
                  <Download aria-hidden />
                  Baixar linhas com erro
                </Button>
              )}
              <Button asChild>
                <Link href="/produtos">Ver produtos</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
