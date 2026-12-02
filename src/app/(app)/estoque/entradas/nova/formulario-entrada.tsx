"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { FileSpreadsheet, Loader2, Minus, Plus, Trash2 } from "lucide-react";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { numeroParaCampo, lerNumero } from "@/lib/catalogo";
import { descreverVariacao, type Local, type VariacaoEncontrada } from "@/lib/estoque";
import { formatarMoeda } from "@/lib/formatos";
import { lerArquivo, lerTabela } from "@/lib/planilha";
import { resolverCodigos, salvarEntrada } from "../../actions";
import { SeletorVariacao } from "../../componentes";

type Item = { variacao_id: string; descricao: string; codigo: string; quantidade: string; custo: string; semCusto: boolean };
const inicial: EstadoFormulario = {};
const COLUNAS = ["codigo", "quantidade", "custo"] as const;
const APELIDOS: Record<string, (typeof COLUNAS)[number]> = {
  ean: "codigo",
  codigo_de_barras: "codigo",
  gtin: "codigo",
  sku: "codigo",
  codigo_interno: "codigo",
  qtd: "quantidade",
  quantidade_recebida: "quantidade",
  custo_unitario: "custo",
  valor_unitario: "custo",
};

export function FormularioEntrada({ id, locais, hoje }: { id: string; locais: Local[]; hoje: string }) {
  const [estado, acao] = useActionState(salvarEntrada, inicial);
  const [cabecalho, setCabecalho] = useState({
    local_id: locais.find((l) => l.padrao)?.id ?? locais[0]?.id ?? "",
    data: hoje,
    fornecedor: "",
    documento: "",
    observacao: "",
  });
  const [itens, setItens] = useState<Item[]>([]);
  const [lendo, setLendo] = useState(false);
  const [errosPlanilha, setErrosPlanilha] = useState<string[]>([]);
  const erros = estado.campos ?? {};

  // Ler o mesmo produto de novo soma 1 na linha que já existe.
  function adicionar(v: VariacaoEncontrada, quantidade = 1, custo?: string) {
    setItens((lista) => {
      const existente = lista.find((i) => i.variacao_id === v.id);
      if (existente) {
        return lista.map((i) =>
          i.variacao_id === v.id ? { ...i, quantidade: String((Number(i.quantidade) || 0) + quantidade), custo: custo || i.custo } : i,
        );
      }
      return [
        ...lista,
        {
          variacao_id: v.id,
          descricao: descreverVariacao(v),
          codigo: v.ean ?? v.codigo,
          quantidade: String(quantidade),
          custo: custo || numeroParaCampo(v.custo),
          semCusto: v.custo === null,
        },
      ];
    });
  }

  const mudar = (variacao: string, campo: "quantidade" | "custo", valor: string) =>
    setItens((lista) => lista.map((i) => (i.variacao_id === variacao ? { ...i, [campo]: valor } : i)));

  async function importar(arquivo: File) {
    setErrosPlanilha([]);
    setLendo(true);
    try {
      const tabela = lerTabela(await lerArquivo(arquivo), COLUNAS, APELIDOS);
      if (!tabela || !tabela.cabecalho.includes("codigo") || !tabela.cabecalho.includes("quantidade")) {
        setErrosPlanilha(["A planilha precisa das colunas codigo (ou ean) e quantidade."]);
        return;
      }
      const mapa = await resolverCodigos(tabela.linhas.map((l) => l.valores.codigo));
      const problemas: string[] = [];
      for (const { linha, valores } of tabela.linhas) {
        const v = mapa[valores.codigo.replace(/\s/g, "")];
        const qtd = Number(valores.quantidade);
        if (!v) problemas.push(`Linha ${linha}: código ${valores.codigo || "vazio"} não encontrado.`);
        else if (!Number.isInteger(qtd) || qtd <= 0) problemas.push(`Linha ${linha}: quantidade inválida.`);
        else adicionar(v, qtd, valores.custo);
      }
      setErrosPlanilha(problemas);
    } catch {
      setErrosPlanilha(["Não foi possível ler o arquivo. Use .xlsx ou .csv."]);
    } finally {
      setLendo(false);
    }
  }

  const total = itens.reduce((soma, i) => soma + (Number(i.quantidade) || 0) * (Number(lerNumero(i.custo)) || 0), 0);
  const unidades = itens.reduce((soma, i) => soma + (Number(i.quantidade) || 0), 0);
  const dados = JSON.stringify({
    id,
    ...cabecalho,
    itens: itens.map(({ variacao_id, quantidade, custo }) => ({ variacao_id, quantidade, custo })),
  });

  return (
    <form action={acao} className="space-y-6" noValidate>
      <input type="hidden" name="dados" value={dados} />
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">Dados da entrada</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo id="local" rotulo="Local" obrigatorio>
            <Select value={cabecalho.local_id} onValueChange={(v) => setCabecalho((c) => ({ ...c, local_id: v }))}>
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
          <CampoTexto
            id="data"
            rotulo="Data"
            type="date"
            obrigatorio
            max={hoje}
            value={cabecalho.data}
            onChange={(e) => setCabecalho((c) => ({ ...c, data: e.target.value }))}
            erro={erros.data}
          />
          <CampoTexto
            id="fornecedor"
            rotulo="Fornecedor"
            maxLength={120}
            value={cabecalho.fornecedor}
            onChange={(e) => setCabecalho((c) => ({ ...c, fornecedor: e.target.value }))}
            erro={erros.fornecedor}
          />
          <CampoTexto
            id="documento"
            rotulo="Nota ou documento"
            maxLength={60}
            value={cabecalho.documento}
            onChange={(e) => setCabecalho((c) => ({ ...c, documento: e.target.value }))}
            erro={erros.documento}
          />
          <div className="sm:col-span-2 lg:col-span-4">
            <Campo id="observacao" rotulo="Observação" erro={erros.observacao}>
              <Textarea
                id="observacao"
                maxLength={300}
                rows={2}
                value={cabecalho.observacao}
                onChange={(e) => setCabecalho((c) => ({ ...c, observacao: e.target.value }))}
              />
            </Campo>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="font-heading text-base">Produtos</CardTitle>
            <CardDescription>Bipe cada unidade ou digite a quantidade. O custo vem do custo médio atual e pode ser trocado.</CardDescription>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
            {lendo ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileSpreadsheet className="size-4" aria-hidden />}
            Carregar planilha
            <input
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              disabled={lendo}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) importar(f);
              }}
            />
          </label>
        </CardHeader>
        <CardContent className="space-y-4">
          <SeletorVariacao aoEscolher={(v) => adicionar(v)} autoFocus erro={erros.itens} />
          {errosPlanilha.length > 0 && (
            <ul role="alert" className="space-y-1 rounded-md bg-danger-bg px-3 py-2 text-sm text-destructive">
              {errosPlanilha.slice(0, 20).map((e) => (
                <li key={e}>{e}</li>
              ))}
              {errosPlanilha.length > 20 && <li>E mais {errosPlanilha.length - 20} linhas com erro.</li>}
            </ul>
          )}
          {itens.length === 0 ? (
            <p className="rounded-md border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
              Nenhum produto ainda. Bipe o primeiro ou carregue uma planilha com as colunas codigo, quantidade e custo.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="w-44">Quantidade</TableHead>
                  <TableHead className="w-36">Custo unitário (R$)</TableHead>
                  <TableHead className="w-32 text-right">Subtotal</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Remover</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.map((item, i) => {
                  const erroQtd = erros[`i.${i}.quantidade`];
                  const erroCusto = erros[`i.${i}.custo`];
                  const erroProduto = erros[`i.${i}.variacao_id`];
                  const subtotal = (Number(item.quantidade) || 0) * (Number(lerNumero(item.custo)) || 0);
                  return (
                    <TableRow key={item.variacao_id}>
                      <TableCell>
                        <p className="font-medium">{item.descricao}</p>
                        <p className="text-xs text-muted-foreground">{item.codigo}</p>
                        {erroProduto && <p className="text-xs text-destructive">{erroProduto}</p>}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-8"
                            aria-label={`Diminuir ${item.descricao}`}
                            onClick={() => mudar(item.variacao_id, "quantidade", String(Math.max(1, (Number(item.quantidade) || 1) - 1)))}
                          >
                            <Minus aria-hidden />
                          </Button>
                          <Input
                            aria-label={`Quantidade de ${item.descricao}`}
                            inputMode="numeric"
                            className="h-8 w-16 text-center"
                            value={item.quantidade}
                            onChange={(e) => mudar(item.variacao_id, "quantidade", e.target.value.replace(/\D/g, ""))}
                            aria-invalid={Boolean(erroQtd) || undefined}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-8"
                            aria-label={`Aumentar ${item.descricao}`}
                            onClick={() => mudar(item.variacao_id, "quantidade", String((Number(item.quantidade) || 0) + 1))}
                          >
                            <Plus aria-hidden />
                          </Button>
                        </div>
                        {erroQtd && <p className="mt-1 text-xs text-destructive">{erroQtd}</p>}
                      </TableCell>
                      <TableCell>
                        <Input
                          aria-label={`Custo unitário de ${item.descricao}`}
                          inputMode="decimal"
                          className="h-8"
                          value={item.custo}
                          placeholder={item.semCusto ? "Obrigatório" : undefined}
                          onChange={(e) => mudar(item.variacao_id, "custo", e.target.value)}
                          aria-invalid={Boolean(erroCusto) || undefined}
                        />
                        {erroCusto && <p className="mt-1 text-xs text-destructive">{erroCusto}</p>}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatarMoeda(subtotal)}</TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remover ${item.descricao}`}
                          onClick={() => setItens((lista) => lista.filter((x) => x.variacao_id !== item.variacao_id))}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <div className="flex justify-end gap-6 text-sm">
            <span>
              {itens.length} {itens.length === 1 ? "produto" : "produtos"} · {unidades} {unidades === 1 ? "unidade" : "unidades"}
            </span>
            <span className="font-medium">Total {formatarMoeda(total)}</span>
          </div>
        </CardContent>
      </Card>

      <MensagemFormulario estado={estado} />
      <div className="flex justify-end gap-2">
        <Button asChild variant="ghost">
          <Link href="/estoque/entradas">Cancelar</Link>
        </Button>
        <BotaoEnviar disabled={!itens.length}>Confirmar entrada</BotaoEnviar>
      </div>
    </form>
  );
}
