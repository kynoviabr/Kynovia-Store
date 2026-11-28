"use client";

import Link from "next/link";
import { useActionState, useState, type KeyboardEvent } from "react";
import { ImageUp, Loader2, Plus, Trash2 } from "lucide-react";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CONCENTRACOES, GENEROS, TIPOS, UNIDADES } from "@/lib/catalogo";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { salvarProduto, type DadosProduto } from "./actions";

export type Variacao = DadosProduto["variacoes"][number] & { chave: string };
export type ProdutoInicial = Omit<DadosProduto, "variacoes"> & { variacoes: Variacao[] };

const NENHUM = "nenhum";
const inicial: EstadoFormulario = {};

export function novaVariacao(): Variacao {
  return {
    chave: crypto.randomUUID(),
    volume: "",
    unidade: "ml",
    ean: "",
    codigo: "",
    preco_venda: "",
    custo: "",
    ativo: true,
  };
}

// Leitor de código de barras termina com Enter: no EAN, Enter só passa para o próximo campo.
function enterVaiParaProximo(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const campos = Array.from(e.currentTarget.form?.querySelectorAll<HTMLElement>("input:not([type=hidden]):not([disabled])") ?? []);
  campos[campos.indexOf(e.currentTarget) + 1]?.focus();
}

function ErroCelula({ id, erro }: { id: string; erro?: string }) {
  if (!erro) return null;
  return (
    <p id={id} className="mt-1 text-xs text-destructive">
      {erro}
    </p>
  );
}

function Foto({
  tenantId,
  produtoId,
  caminho,
  urlInicial,
  aoEnviar,
}: {
  tenantId: string;
  produtoId: string;
  caminho: string;
  urlInicial: string | null;
  aoEnviar: (caminho: string) => void;
}) {
  const [previa, setPrevia] = useState<string | null>(urlInicial);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(arquivo: File) {
    setErro(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(arquivo.type)) return setErro("Use PNG, JPG ou WEBP.");
    if (arquivo.size > 2 * 1024 * 1024) return setErro("A foto precisa ter até 2 MB.");
    setEnviando(true);
    const extensao = arquivo.type.split("/")[1];
    const destino = `${tenantId}/produto/${produtoId}/foto-${Date.now()}.${extensao}`;
    const { error } = await criarClienteNavegador().storage.from("produtos").upload(destino, arquivo, { cacheControl: "3600" });
    setEnviando(false);
    if (error) return setErro("Não foi possível enviar a foto. Tente de novo.");
    setPrevia(URL.createObjectURL(arquivo));
    aoEnviar(destino);
  }

  return (
    <Campo id="foto" rotulo="Foto" erro={erro ?? undefined} ajuda="PNG, JPG ou WEBP, até 2 MB. Opcional.">
      <div className="flex items-center gap-3">
        <div className="flex size-20 items-center justify-center overflow-hidden rounded-md border bg-subtle">
          {previa ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previa} alt="Foto do produto" className="size-full object-cover" />
          ) : (
            <ImageUp className="size-5 text-texto-suave" aria-hidden />
          )}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
          {enviando ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImageUp className="size-4" aria-hidden />}
          {caminho ? "Trocar foto" : "Enviar foto"}
          <input
            id="foto"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={enviando}
            onChange={(e) => e.target.files?.[0] && enviar(e.target.files[0])}
          />
        </label>
      </div>
    </Campo>
  );
}

export function FormularioProduto({
  produto: produtoInicial,
  marcas,
  tenantId,
  fotoUrl,
}: {
  produto: ProdutoInicial;
  marcas: string[];
  tenantId: string;
  fotoUrl: string | null;
}) {
  const [estado, acao] = useActionState(salvarProduto, inicial);
  const [produto, setProduto] = useState(produtoInicial);
  const erros = estado.campos ?? {};

  const mudar = <K extends keyof ProdutoInicial>(campo: K, valor: ProdutoInicial[K]) =>
    setProduto((p) => ({ ...p, [campo]: valor }));
  const mudarVariacao = <K extends keyof Variacao>(chave: string, campo: K, valor: Variacao[K]) =>
    setProduto((p) => ({ ...p, variacoes: p.variacoes.map((v) => (v.chave === chave ? { ...v, [campo]: valor } : v)) }));

  // A chave local das linhas vai junto, mas o servidor descarta (o zod ignora campos extras).
  const dados = JSON.stringify(produto);

  return (
    <form action={acao} className="space-y-6" noValidate>
      <input type="hidden" name="dados" value={dados} />
      <MensagemFormulario estado={estado} />

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">Dados do produto</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <CampoTexto
            id="marca"
            rotulo="Marca"
            list="lista-marcas"
            autoComplete="off"
            value={produto.marca}
            onChange={(e) => mudar("marca", e.target.value)}
            erro={erros.marca}
            ajuda="Escolha uma da lista ou digite uma nova."
          />
          <datalist id="lista-marcas">
            {marcas.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <CampoTexto
            id="nome"
            rotulo="Nome do produto"
            obrigatorio
            value={produto.nome}
            onChange={(e) => mudar("nome", e.target.value)}
            erro={erros.nome}
          />
          <Campo id="tipo" rotulo="Tipo" obrigatorio erro={erros.tipo}>
            <Select
              value={produto.tipo || undefined}
              onValueChange={(v) => setProduto((p) => ({ ...p, tipo: v, concentracao: v === "perfume" ? p.concentracao : "" }))}
            >
              <SelectTrigger id="tipo" className="h-9 w-full" aria-invalid={Boolean(erros.tipo) || undefined}>
                <SelectValue placeholder="Escolha o tipo" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(TIPOS).map(([codigo, nome]) => (
                  <SelectItem key={codigo} value={codigo}>
                    {nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <Campo
            id="concentracao"
            rotulo="Concentração"
            erro={erros.concentracao}
            ajuda={produto.tipo === "perfume" ? undefined : "Só para perfume."}
          >
            <Select
              value={produto.concentracao || NENHUM}
              onValueChange={(v) => mudar("concentracao", v === NENHUM ? "" : v)}
              disabled={produto.tipo !== "perfume"}
            >
              <SelectTrigger id="concentracao" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>Não informar</SelectItem>
                {Object.entries(CONCENTRACOES).map(([codigo, nome]) => (
                  <SelectItem key={codigo} value={codigo}>
                    {nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <Campo id="genero" rotulo="Gênero" erro={erros.genero}>
            <Select value={produto.genero || NENHUM} onValueChange={(v) => mudar("genero", v === NENHUM ? "" : v)}>
              <SelectTrigger id="genero" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>Não informar</SelectItem>
                {Object.entries(GENEROS).map(([codigo, nome]) => (
                  <SelectItem key={codigo} value={codigo}>
                    {nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <Foto
            tenantId={tenantId}
            produtoId={produto.id}
            caminho={produto.foto_path}
            urlInicial={fotoUrl}
            aoEnviar={(caminho) => mudar("foto_path", caminho)}
          />
          <div className="sm:col-span-2">
            <Campo id="descricao" rotulo="Descrição curta" erro={erros.descricao} ajuda="Até 500 caracteres. Opcional.">
              <Textarea
                id="descricao"
                rows={2}
                maxLength={500}
                value={produto.descricao}
                onChange={(e) => mudar("descricao", e.target.value)}
              />
            </Campo>
          </div>
          {!produto.novo && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Checkbox checked={produto.ativo} onCheckedChange={(v) => mudar("ativo", v === true)} />
              Produto ativo (aparece no PDV)
            </label>
          )}
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">Variações</CardTitle>
          <CardDescription>
            Cada volume é vendido e contado no estoque separado. Sem código interno, o sistema gera um. O custo não
            aparece para o caixa.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {erros.variacoes && <p className="text-sm text-destructive">{erros.variacoes}</p>}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-2 font-medium">Volume</th>
                  <th className="pb-2 pr-2 font-medium">Unidade</th>
                  <th className="pb-2 pr-2 font-medium">EAN</th>
                  <th className="pb-2 pr-2 font-medium">Código interno</th>
                  <th className="pb-2 pr-2 font-medium">
                    Preço de venda<span className="text-destructive" aria-hidden>*</span>
                  </th>
                  <th className="pb-2 pr-2 font-medium">Custo</th>
                  <th className="pb-2 pr-2 font-medium">Ativa</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody>
                {produto.variacoes.map((v, i) => {
                  const erro = (campo: string) => erros[`v.${i}.${campo}`];
                  const celula = (campo: "volume" | "ean" | "codigo" | "preco_venda" | "custo", rotulo: string, extra = {}) => (
                    <td className="py-1 pr-2 align-top">
                      <Input
                        aria-label={`${rotulo} da variação ${i + 1}`}
                        className="h-9"
                        value={v[campo]}
                        onChange={(e) => mudarVariacao(v.chave, campo, e.target.value)}
                        aria-invalid={Boolean(erro(campo)) || undefined}
                        aria-describedby={erro(campo) ? `v-${i}-${campo}-erro` : undefined}
                        {...extra}
                      />
                      <ErroCelula id={`v-${i}-${campo}-erro`} erro={erro(campo)} />
                    </td>
                  );
                  return (
                    <tr key={v.chave} className="border-t">
                      {celula("volume", "Volume", { inputMode: "decimal", placeholder: "50", className: "h-9 w-20" })}
                      <td className="py-1 pr-2 align-top">
                        <Select value={v.unidade} onValueChange={(u) => mudarVariacao(v.chave, "unidade", u)}>
                          <SelectTrigger aria-label={`Unidade da variação ${i + 1}`} className="h-9 w-20">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.keys(UNIDADES).map((u) => (
                              <SelectItem key={u} value={u}>
                                {u}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      {celula("ean", "EAN", { inputMode: "numeric", onKeyDown: enterVaiParaProximo, className: "h-9 w-40 font-mono" })}
                      {celula("codigo", "Código interno", { placeholder: "Automático", className: "h-9 w-28 font-mono" })}
                      {celula("preco_venda", "Preço de venda", { inputMode: "decimal", placeholder: "0,00", className: "h-9 w-28" })}
                      {celula("custo", "Custo", { inputMode: "decimal", placeholder: "0,00", className: "h-9 w-28" })}
                      <td className="py-1 pr-2 align-top">
                        <div className="flex h-9 items-center">
                          <Checkbox
                            aria-label={`Variação ${i + 1} ativa`}
                            checked={v.ativo}
                            disabled={!produto.ativo}
                            onCheckedChange={(c) => mudarVariacao(v.chave, "ativo", c === true)}
                          />
                        </div>
                      </td>
                      <td className="py-1 align-top">
                        {/* Variação já salva não é apagada: só inativada. */}
                        {!v.id && produto.variacoes.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remover variação ${i + 1}`}
                            onClick={() => setProduto((p) => ({ ...p, variacoes: p.variacoes.filter((x) => x.chave !== v.chave) }))}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setProduto((p) => ({ ...p, variacoes: [...p.variacoes, novaVariacao()] }))}
          >
            <Plus aria-hidden />
            Adicionar volume
          </Button>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button asChild variant="ghost">
          <Link href="/produtos">Cancelar</Link>
        </Button>
        <BotaoEnviar>{produto.novo ? "Cadastrar produto" : "Salvar alterações"}</BotaoEnviar>
      </div>
    </form>
  );
}
