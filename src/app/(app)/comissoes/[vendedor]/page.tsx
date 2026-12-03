import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

export default function PaginaComissaoVendedor(props: PageProps<"/comissoes/[vendedor]">) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo {...props} />
      </Suspense>
    </div>
  );
}

const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

async function Conteudo({ params, searchParams }: PageProps<"/comissoes/[vendedor]">) {
  await exigirLoja();
  const [{ vendedor }, busca] = await Promise.all([params, searchParams]);
  const pedido = (Array.isArray(busca.mes) ? busca.mes[0] : busca.mes) ?? "";
  const mes = /^\d{4}-\d{2}$/.test(pedido) ? pedido : hojeSP().slice(0, 7);
  if (!/^[0-9a-f-]{36}$/i.test(vendedor)) return <EstadoVazio titulo="Vendedor não encontrado" />;
  const supabase = await criarClienteServidor();
  const [{ data: v }, { data: vendas, error }] = await Promise.all([
    supabase.from("vendedores").select("nome").eq("id", vendedor).maybeSingle(),
    supabase.rpc("vendas_do_vendedor", { p_vendedor: vendedor, p_mes: `${mes}-01` }),
  ]);
  const comissao = (vendas ?? []).reduce((s, x) => s + Number(x.comissao), 0);

  return (
    <>
      <header className="space-y-2">
        <Link href={`/comissoes?mes=${mes}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          Comissões
        </Link>
        <h1 className="text-2xl">{v?.nome ?? "Vendedor"}</h1>
        <p className="text-sm text-muted-foreground">
          Vendas de {mes.split("-").reverse().join("/")} · comissão {formatarMoeda(comissao)}
        </p>
      </header>
      {error ? (
        <EstadoErro titulo="Não foi possível carregar as vendas." descricao={error.message} />
      ) : !vendas?.length ? (
        <EstadoVazio titulo="Nenhuma venda neste mês" />
      ) : (
        <Card className="shadow-card">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Venda</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">%</TableHead>
                  <TableHead className="text-right">Comissão</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendas.map((x) => (
                  <TableRow key={x.venda_id}>
                    <TableCell>
                      <Link href={`/vendas/${x.venda_id}`} className="font-mono hover:underline">
                        {String(x.numero).padStart(6, "0")}
                      </Link>
                      {x.estado === "cancelada" && (
                        <Badge variant="outline" className="ml-2 text-muted-foreground">
                          Cancelada
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{formatarDataHora(x.criada_em)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarMoeda(Number(x.total))}</TableCell>
                    <TableCell className="text-right tabular-nums">{String(x.percentual).replace(".", ",")}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarMoeda(Number(x.comissao))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
