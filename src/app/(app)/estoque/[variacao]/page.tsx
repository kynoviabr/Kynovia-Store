import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio, SemPermissao } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TIPOS_MOVIMENTO } from "@/lib/estoque";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarLocais, carregarNomesEquipe } from "../dados";
import { Ajustar, Minimo, Transferir } from "./acoes";

export default function PaginaVariacaoEstoque({ params }: PageProps<"/estoque/[variacao]">) {
  return (
    <Suspense fallback={<EstadoCarregando linhas={5} />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

const ORIGEM_LINK: Record<string, string> = { entrada: "/estoque/entradas/", contagem: "/estoque/contagens/" };

async function Conteudo({ params }: { params: PageProps<"/estoque/[variacao]">["params"] }) {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") {
    return <SemPermissao descricao="O histórico do estoque é de dono e gerente." link={{ href: "/estoque", texto: "Ver estoque" }} />;
  }
  const { variacao: id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <EstadoVazio titulo="Produto não encontrado" />;

  const supabase = await criarClienteServidor();
  const [{ data: v, error }, { locais, erro: erroLocais }, { data: saldos }, { data: movimentos }, nomes] = await Promise.all([
    supabase
      .from("variacoes")
      .select("id, nome, ean, codigo, ativo, produtos(id, nome, marcas(nome)), variacoes_custo(custo), variacoes_estoque(minimo)")
      .eq("id", id)
      .maybeSingle(),
    carregarLocais(),
    supabase.from("saldos").select("local_id, quantidade").eq("variacao_id", id),
    supabase
      .from("movimentos")
      .select("id, tipo, quantidade, custo_unitario, saldo_apos, local_id, origem_tipo, origem_id, observacao, quem, quando")
      .eq("variacao_id", id)
      .order("quando", { ascending: false })
      .order("id", { ascending: false })
      .limit(100),
    carregarNomesEquipe(),
  ]);
  if (error || erroLocais) return <EstadoErro titulo="Não foi possível carregar o produto." />;
  if (!v) return <EstadoVazio titulo="Produto não encontrado" descricao="Ele pode ter sido removido ou ser de outra loja." />;

  const porLocal = Object.fromEntries((saldos ?? []).map((s) => [s.local_id, s.quantidade]));
  const total = Object.values(porLocal).reduce((a, b) => a + b, 0);
  const ativos = locais.filter((l) => l.ativo);
  const nomeLocal = Object.fromEntries(locais.map((l) => [l.id, l.nome]));
  const custo = v.variacoes_custo?.custo ?? null;
  const minimo = v.variacoes_estoque?.minimo ?? null;

  return (
    <>
      <header className="space-y-2">
        <Link href="/estoque" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          Estoque
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl">
              {v.produtos?.nome} · {v.nome}
            </h1>
            <p className="text-sm text-muted-foreground">
              {[v.produtos?.marcas?.nome, v.ean ? `EAN ${v.ean}` : null, `Código ${v.codigo}`].filter(Boolean).join(" · ")}
              {!v.ativo && " · Inativo"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Transferir variacao={v.id} locais={ativos} saldos={porLocal} />
            <Ajustar variacao={v.id} locais={ativos} saldos={porLocal} />
          </div>
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Saldo por local</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 sm:grid-cols-3">
              {ativos.map((l) => (
                <div key={l.id} className="rounded-lg border bg-subtle/40 px-3.5 py-2.5">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {l.nome}
                    {l.vende && " · vende"}
                  </dt>
                  <dd className={(porLocal[l.id] ?? 0) < 0 ? "font-heading text-xl font-medium tracking-tight tabular-nums text-destructive" : "font-heading text-xl font-medium tracking-tight tabular-nums"}>
                    {porLocal[l.id] ?? 0}
                  </dd>
                </div>
              ))}
              <div className="rounded-lg border bg-subtle px-3.5 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">Total</dt>
                <dd className="font-heading text-xl font-medium tracking-tight tabular-nums">{total}</dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-muted-foreground">
              Custo médio: {custo === null ? "sem custo" : formatarMoeda(Number(custo))}
              {custo !== null && total > 0 && ` · Valor: ${formatarMoeda(total * Number(custo))}`}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Reposição</CardTitle>
          </CardHeader>
          <CardContent>
            <Minimo variacao={v.id} minimo={minimo} />
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">Movimentos</CardTitle>
        </CardHeader>
        <CardContent>
          {!movimentos?.length ? (
            <EstadoVazio titulo="Nenhum movimento ainda" descricao="Entradas, contagens, perdas e vendas aparecem aqui." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Local</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                  <TableHead className="text-right">Saldo no local</TableHead>
                  <TableHead className="text-right">Custo</TableHead>
                  <TableHead>Quem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movimentos.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="whitespace-nowrap">{formatarDataHora(m.quando)}</TableCell>
                    <TableCell className="min-w-40 whitespace-normal">
                      {m.origem_tipo && m.origem_id && ORIGEM_LINK[m.origem_tipo] ? (
                        <Link href={`${ORIGEM_LINK[m.origem_tipo]}${m.origem_id}`} className="hover:underline">
                          {TIPOS_MOVIMENTO[m.tipo] ?? m.tipo}
                        </Link>
                      ) : (
                        (TIPOS_MOVIMENTO[m.tipo] ?? m.tipo)
                      )}
                      {m.observacao && <p className="text-xs text-muted-foreground">{m.observacao}</p>}
                    </TableCell>
                    <TableCell>{nomeLocal[m.local_id] ?? ""}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Badge variant="outline" className={m.quantidade < 0 ? "text-destructive" : m.quantidade > 0 ? "text-success" : ""}>
                        {m.quantidade > 0 ? `+${m.quantidade}` : m.quantidade}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{m.saldo_apos}</TableCell>
                    <TableCell className="text-right tabular-nums">{m.custo_unitario === null ? "—" : formatarMoeda(Number(m.custo_unitario))}</TableCell>
                    <TableCell className="text-sm">{m.quem ? (nomes[m.quem] ?? "") : ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {movimentos?.length === 100 && <p className="mt-2 text-xs text-muted-foreground">Mostrando os 100 movimentos mais recentes.</p>}
        </CardContent>
      </Card>
    </>
  );
}
