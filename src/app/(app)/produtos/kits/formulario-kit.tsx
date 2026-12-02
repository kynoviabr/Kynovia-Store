"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { BotaoEnviar, CampoTexto, MensagemFormulario, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { descreverVariacao } from "@/lib/estoque";
import { formatarMoeda } from "@/lib/formatos";
import { SeletorVariacao } from "../../estoque/componentes";
import { salvarKit } from "../actions";

export type ComponenteKit = { variacao_id: string; descricao: string; codigo: string; quantidade: number; custo: number | null; preco: number | null };
export type KitInicial = {
  id: string;
  novo: boolean;
  nome: string;
  preco_venda: string;
  ean: string;
  codigo: string;
  ativo: boolean;
  componentes: ComponenteKit[];
};

export function FormularioKit({ kit: inicial, podeVerCusto }: { kit: KitInicial; podeVerCusto: boolean }) {
  const [estado, acao] = useActionState(salvarKit, {} as EstadoFormulario);
  const [kit, setKit] = useState(inicial);
  const erros = estado.campos ?? {};
  const mudarQtd = (id: string, q: number) =>
    setKit((k) => ({ ...k, componentes: k.componentes.map((c) => (c.variacao_id === id ? { ...c, quantidade: Math.min(99, Math.max(1, q)) } : c)) }));
  const custo = kit.componentes.every((c) => c.custo !== null) ? kit.componentes.reduce((s, c) => s + (c.custo ?? 0) * c.quantidade, 0) : null;
  const avulso = kit.componentes.every((c) => c.preco !== null) ? kit.componentes.reduce((s, c) => s + (c.preco ?? 0) * c.quantidade, 0) : null;
  const dados = JSON.stringify({ ...kit, componentes: kit.componentes.map(({ variacao_id, quantidade }) => ({ variacao_id, quantidade })) });

  return (
    <form action={acao} className="space-y-6" noValidate>
      <input type="hidden" name="dados" value={dados} />
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">Dados do kit</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <CampoTexto id="nome" rotulo="Nome" obrigatorio maxLength={150} value={kit.nome} onChange={(e) => setKit({ ...kit, nome: e.target.value })} erro={erros.nome} />
          </div>
          <CampoTexto
            id="preco"
            rotulo="Preço de venda (R$)"
            obrigatorio
            inputMode="decimal"
            value={kit.preco_venda}
            onChange={(e) => setKit({ ...kit, preco_venda: e.target.value })}
            erro={erros.preco_venda}
            ajuda={avulso !== null ? `Os produtos avulsos somam ${formatarMoeda(avulso)}.` : undefined}
          />
          <CampoTexto
            id="ean"
            rotulo="EAN"
            inputMode="numeric"
            value={kit.ean}
            onChange={(e) => setKit({ ...kit, ean: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            erro={erros.ean}
            ajuda="Opcional. Sem EAN, o kit é achado pelo código."
          />
          <CampoTexto
            id="codigo"
            rotulo="Código interno"
            maxLength={30}
            value={kit.codigo}
            onChange={(e) => setKit({ ...kit, codigo: e.target.value })}
            erro={erros.codigo}
            ajuda="Em branco, o sistema gera."
          />
          {!kit.novo && (
            <div className="flex items-center gap-2 self-end pb-2">
              <Checkbox id="ativo" checked={kit.ativo} onCheckedChange={(v) => setKit({ ...kit, ativo: v === true })} />
              <Label htmlFor="ativo" className="font-normal">
                Kit ativo (aparece no PDV)
              </Label>
            </div>
          )}
        </CardContent>
      </Card>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">Produtos do kit</CardTitle>
          <CardDescription>Na venda, o estoque baixa de cada um deles.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SeletorVariacao
            mostrarSaldo={false}
            erro={erros.componentes}
            aoEscolher={(v) =>
              setKit((k) =>
                k.componentes.some((c) => c.variacao_id === v.id)
                  ? { ...k, componentes: k.componentes.map((c) => (c.variacao_id === v.id ? { ...c, quantidade: c.quantidade + 1 } : c)) }
                  : {
                      ...k,
                      componentes: [...k.componentes, { variacao_id: v.id, descricao: descreverVariacao(v), codigo: v.ean ?? v.codigo, quantidade: 1, custo: v.custo, preco: null }],
                    },
              )
            }
          />
          {kit.componentes.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="w-40">Quantidade</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Remover</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {kit.componentes.map((c, i) => (
                  <TableRow key={c.variacao_id}>
                    <TableCell>
                      <p className="font-medium">{c.descricao}</p>
                      <p className="text-xs text-muted-foreground">{c.codigo}</p>
                      {erros[`c.${i}`] && <p className="text-xs text-destructive">{erros[`c.${i}`]}</p>}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button type="button" variant="outline" size="icon" className="size-8" aria-label={`Diminuir ${c.descricao}`} onClick={() => mudarQtd(c.variacao_id, c.quantidade - 1)}>
                          <Minus aria-hidden />
                        </Button>
                        <span className="w-8 text-center tabular-nums">{c.quantidade}</span>
                        <Button type="button" variant="outline" size="icon" className="size-8" aria-label={`Aumentar ${c.descricao}`} onClick={() => mudarQtd(c.variacao_id, c.quantidade + 1)}>
                          <Plus aria-hidden />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remover ${c.descricao}`}
                        onClick={() => setKit((k) => ({ ...k, componentes: k.componentes.filter((x) => x.variacao_id !== c.variacao_id) }))}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {podeVerCusto && kit.componentes.length > 0 && (
            <p className="text-sm text-muted-foreground">Custo do kit: {custo === null ? "algum produto está sem custo" : formatarMoeda(custo)}</p>
          )}
        </CardContent>
      </Card>
      <MensagemFormulario estado={estado} />
      <div className="flex justify-end gap-2">
        <Button asChild variant="ghost">
          <Link href="/produtos">Cancelar</Link>
        </Button>
        <BotaoEnviar>Salvar kit</BotaoEnviar>
      </div>
    </form>
  );
}
