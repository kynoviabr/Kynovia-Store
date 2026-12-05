"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { CheckCircle2, Download, Loader2, Upload } from "lucide-react";
import { Campo, MensagemFormulario } from "@/components/formulario";
import { TabelaErros } from "@/components/tabela-erros";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Local } from "@/lib/estoque";
import { baixarCsv, lerArquivo, lerTabela } from "@/lib/planilha";
import { importarContagemInicial, type LinhaContagem, type ResultadoContagemInicial } from "../../actions";

const COLUNAS = ["codigo", "quantidade", "custo"] as const;
const APELIDOS: Record<string, (typeof COLUNAS)[number]> = {
  ean: "codigo",
  codigo_de_barras: "codigo",
  gtin: "codigo",
  sku: "codigo",
  codigo_interno: "codigo",
  qtd: "quantidade",
  estoque: "quantidade",
  saldo: "quantidade",
  custo_unitario: "custo",
};

export function ImportadorContagem({ locais }: { locais: Local[] }) {
  const [local, setLocal] = useState(locais.find((l) => l.padrao)?.id ?? locais[0]?.id ?? "");
  const [arquivo, setArquivo] = useState("");
  const [linhas, setLinhas] = useState<LinhaContagem[] | null>(null);
  const [previa, setPrevia] = useState<ResultadoContagemInicial | null>(null);
  const [final, setFinal] = useState<ResultadoContagemInicial | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, iniciar] = useTransition();

  function escolher(f: File) {
    setErro(null);
    setPrevia(null);
    setFinal(null);
    setArquivo(f.name);
    iniciar(async () => {
      try {
        const tabela = lerTabela(await lerArquivo(f), COLUNAS, APELIDOS);
        if (!tabela || !tabela.cabecalho.includes("codigo") || !tabela.cabecalho.includes("quantidade")) {
          setErro("A planilha precisa das colunas codigo (ou ean) e quantidade. Use o modelo.");
          return;
        }
        if (!tabela.linhas.length) return setErro("O arquivo não tem linhas abaixo do cabeçalho.");
        const lidas = tabela.linhas.map(({ linha, valores }) => ({ linha, ...valores }));
        setLinhas(lidas);
        const r = await importarContagemInicial(local, lidas, false, f.name);
        if (r.erro) setErro(r.erro);
        setPrevia(r.resultado ?? null);
      } catch {
        setErro("Não foi possível ler o arquivo. Use .xlsx ou .csv.");
      }
    });
  }

  function confirmar() {
    if (!linhas) return;
    iniciar(async () => {
      const r = await importarContagemInicial(local, linhas, true, arquivo);
      if (r.erro) return setErro(r.erro);
      setFinal(r.resultado ?? null);
      setPrevia(null);
    });
  }

  function baixarErros(r: ResultadoContagemInicial) {
    const porLinha = new Map(r.erros.map((e) => [e.linha, e.mensagem]));
    baixarCsv(
      "contagem-com-erro.csv",
      ["codigo", "quantidade", "custo", "erro"],
      (linhas ?? []).filter((l) => porLinha.has(l.linha)).map((l) => [l.codigo, l.quantidade, l.custo, porLinha.get(l.linha) ?? ""]),
    );
  }

  if (final) {
    return (
      <Card className="shadow-card">
        <CardContent className="space-y-4">
          <p role="status" className="flex items-center gap-2 rounded-xl border border-success/20 bg-success-bg px-4 py-3 text-sm text-success">
            <CheckCircle2 className="size-4" aria-hidden />
            Contagem gravada: {final.validas} {final.validas === 1 ? "produto" : "produtos"}, {final.unidades} unidades.
          </p>
          {final.erros.length > 0 && (
            <>
              <p className="text-sm">{final.erros.length} linhas ficaram de fora. Corrija e envie só elas de novo.</p>
              <Button variant="outline" onClick={() => baixarErros(final)}>
                <Download aria-hidden />
                Baixar linhas com erro
              </Button>
            </>
          )}
          <div className="flex gap-2">
            <Button asChild>
              <Link href="/estoque">Ver estoque</Link>
            </Button>
            {final.contagem_id && (
              <Button asChild variant="outline">
                <Link href={`/estoque/contagens/${final.contagem_id}`}>Ver contagem</Link>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">1. Escolha o local e envie a planilha</CardTitle>
          <CardDescription>
            Uma linha por produto, com as colunas codigo (EAN ou código interno), quantidade e, se quiser, custo. Produto já contado no local fica de fora.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-4">
          <div className="w-56">
            <Campo id="local" rotulo="Local" obrigatorio>
              <Select value={local} onValueChange={(v) => { setLocal(v); setPrevia(null); }}>
                <SelectTrigger id="local" className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {locais.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
          </div>
          <Button asChild variant="outline">
            <a href="/modelo-contagem.csv" download>
              <Download aria-hidden />
              Baixar modelo
            </a>
          </Button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 has-disabled:pointer-events-none has-disabled:opacity-50">
            {carregando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
            Enviar planilha
            <input
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              disabled={carregando}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) escolher(f);
              }}
            />
          </label>
        </CardContent>
      </Card>
      <MensagemFormulario estado={erro ? { erro } : undefined} />
      {previa && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">2. Confira antes de gravar</CardTitle>
            <CardDescription>{arquivo}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border bg-subtle/40 px-3.5 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">Produtos válidos</dt>
                <dd className="font-heading text-xl font-medium tracking-tight tabular-nums">{previa.validas}</dd>
              </div>
              <div className="rounded-lg border bg-subtle/40 px-3.5 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">Unidades</dt>
                <dd className="font-heading text-xl font-medium tracking-tight tabular-nums">{previa.unidades}</dd>
              </div>
              <div className="rounded-lg border bg-subtle/40 px-3.5 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">Linhas com erro</dt>
                <dd className="font-heading text-xl font-medium tracking-tight tabular-nums">{previa.erros.length}</dd>
              </div>
            </dl>
            {previa.erros.length > 0 && <TabelaErros erros={previa.erros} />}
            <div className="flex flex-wrap gap-2">
              <Button onClick={confirmar} disabled={carregando || previa.validas === 0}>
                {carregando && <Loader2 className="animate-spin" aria-hidden />}
                Gravar {previa.validas} {previa.validas === 1 ? "produto" : "produtos"}
              </Button>
              {previa.erros.length > 0 && (
                <Button variant="outline" onClick={() => baixarErros(previa)}>
                  <Download aria-hidden />
                  Baixar linhas com erro
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
