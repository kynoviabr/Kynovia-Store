import { Suspense } from "react";
import Link from "next/link";
import { Ban, Receipt, ShoppingBag, Wallet } from "lucide-react";
import { Indicador } from "@/components/indicador";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarData, formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { NOMES_FORMA } from "@/lib/pdv";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarNomesVendedores } from "../pdv/dados";
import { FormularioFiltro } from "@/components/formulario-filtro";

export default function PaginaVendas({ searchParams }: PageProps<"/vendas">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

async function Conteudo({ searchParams }: { searchParams: PageProps<"/vendas">["searchParams"] }) {
  const sessao = await exigirLoja();
  const gestao = sessao.papel !== "caixa";
  const busca = await searchParams;
  const valor = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(valor(busca.dia)) ? valor(busca.dia) : hoje();

  const supabase = await criarClienteServidor();
  // Dia no fuso da loja: de 00:00 a 23:59 em São Paulo.
  let consulta = supabase
    .from("vendas")
    .select("id, numero, total, estado, criada_em, vendedor_id, clientes(nome), vendas_pagamentos(tipo, valor)")
    .order("numero", { ascending: false })
    .limit(300);
  if (gestao) consulta = consulta.gte("criada_em", `${dia}T00:00:00-03:00`).lte("criada_em", `${dia}T23:59:59.999-03:00`);
  const [{ data: vendas, error }, nomes] = await Promise.all([consulta, carregarNomesVendedores()]);
  const concluidas = (vendas ?? []).filter((v) => v.estado === "concluida");
  const total = concluidas.reduce((s, v) => s + Number(v.total), 0);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl tracking-tight">Vendas</h1>
          <p className="text-sm text-muted-foreground">
            {gestao ? "Vendas do dia. Dono e gerente cancelam no mesmo dia." : "Vendas do caixa aberto."}
          </p>
        </div>
        {gestao && (
          <FormularioFiltro action="/vendas" className="flex items-end gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="dia">Dia</Label>
              <Input id="dia" name="dia" type="date" defaultValue={dia} max={hoje()} className="h-9" />
            </div>
            <Button type="submit" variant="outline" className="h-9">
              Ver
            </Button>
          </FormularioFiltro>
        )}
      </header>
      {error ? (
        <EstadoErro titulo="Não foi possível carregar as vendas." />
      ) : !vendas?.length ? (
        <EstadoVazio
          titulo="Nenhuma venda"
          descricao={gestao ? "Não houve venda neste dia." : "Ainda não houve venda neste caixa."}
          acao={
            <Button asChild>
              <Link href="/pdv">Ir para o PDV</Link>
            </Button>
          }
        />
      ) : (
        <>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Indicador rotulo="Vendido" valor={formatarMoeda(total)} icone={Wallet} nota={gestao ? (dia === hoje() ? "hoje" : formatarData(`${dia}T12:00:00-03:00`)) : "neste caixa"} />
          <Indicador rotulo="Vendas concluídas" valor={String(concluidas.length)} icone={Receipt} />
          <Indicador rotulo="Ticket médio" valor={concluidas.length ? formatarMoeda(total / concluidas.length) : "—"} icone={ShoppingBag} />
          <Indicador
            rotulo="Canceladas"
            valor={String(vendas.length - concluidas.length)}
            icone={Ban}
            nota={vendas.length - concluidas.length ? formatarMoeda(vendas.filter((v) => v.estado === "cancelada").reduce((s, v) => s + Number(v.total), 0)) : undefined}
          />
        </dl>
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Venda</TableHead>
                  <TableHead>Hora</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Vendedor</TableHead>
                  <TableHead>Pagamento</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendas.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell>
                      <Link href={`/vendas/${v.id}`} className="font-mono font-medium hover:underline">
                        {String(v.numero).padStart(6, "0")}
                      </Link>
                      {v.estado === "cancelada" && (
                        <Badge variant="outline" className="ml-2 text-muted-foreground">
                          Cancelada
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{formatarDataHora(v.criada_em).slice(-5)}</TableCell>
                    <TableCell>{v.clientes?.nome ?? <span className="text-muted-foreground">—</span>}</TableCell>
                    <TableCell>{v.vendedor_id ? (nomes[v.vendedor_id] ?? "") : ""}</TableCell>
                    <TableCell className="text-sm">{[...new Set(v.vendas_pagamentos.map((p) => NOMES_FORMA[p.tipo] ?? p.tipo))].join(", ")}</TableCell>
                    <TableCell className={v.estado === "cancelada" ? "text-right text-muted-foreground line-through tabular-nums" : "text-right tabular-nums"}>
                      {formatarMoeda(Number(v.total))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="mt-4 text-right text-sm">
              {concluidas.length} {concluidas.length === 1 ? "venda concluída" : "vendas concluídas"} ·{" "}
              <span className="font-medium">{formatarMoeda(total)}</span>
            </p>
          </CardContent>
        </Card>
        </>
      )}
    </>
  );
}
