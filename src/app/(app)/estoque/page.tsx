import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, ClipboardList, PackagePlus, PackageX } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TIPOS } from "@/lib/catalogo";
import { SITUACOES_ESTOQUE } from "@/lib/estoque";
import { formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarMarcas } from "../produtos/dados";
import { FiltrosEstoque } from "./componentes";
import { carregarLocais } from "./dados";

const POR_PAGINA = 50;
type Busca = Awaited<PageProps<"/estoque">["searchParams"]>;
const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function PaginaEstoque({ searchParams }: PageProps<"/estoque">) {
  return (
    <Suspense fallback={<EstadoCarregando linhas={5} />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

function Numero({ rotulo, valor, alerta }: { rotulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="rounded-md border bg-card px-3 py-2">
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className={alerta ? "font-heading text-xl font-semibold text-warning" : "font-heading text-xl font-semibold"}>{valor}</dd>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirLoja();
  const busca = await searchParams;
  const gestao = sessao.papel !== "caixa";
  const termo = primeiro(busca.q).slice(0, 100);
  const marca = primeiro(busca.marca);
  const tipo = primeiro(busca.tipo);
  const situacao = primeiro(busca.situacao);
  const pagina = Math.max(1, Number(primeiro(busca.pagina)) || 1);

  const supabase = await criarClienteServidor();
  const [lista, resumo, { marcas }, { locais, erro: erroLocais }] = await Promise.all([
    supabase.rpc("buscar_estoque", {
      p_termo: termo || undefined,
      p_marca: /^[0-9a-f-]{36}$/i.test(marca) ? marca : undefined,
      p_tipo: tipo in TIPOS ? tipo : undefined,
      p_situacao: situacao in SITUACOES_ESTOQUE ? situacao : "todos",
      p_limite: POR_PAGINA,
      p_inicio: (pagina - 1) * POR_PAGINA,
    }),
    supabase.rpc("resumo_estoque").maybeSingle(),
    carregarMarcas(),
    carregarLocais(),
  ]);

  const linhas = lista.data ?? [];
  const total = Number(linhas[0]?.total ?? 0);
  // O caixa vê só a coluna do local que vende.
  const colunas = locais.filter((l) => l.ativo && (gestao || l.vende));
  const r = resumo.data;
  const filtrando = Boolean(termo || marca || tipo || situacao);
  const parametros = (n: number) => {
    const p = new URLSearchParams();
    if (termo) p.set("q", termo);
    if (marca) p.set("marca", marca);
    if (tipo) p.set("tipo", tipo);
    if (situacao) p.set("situacao", situacao);
    p.set("pagina", String(n));
    return `/estoque?${p}`;
  };

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">Estoque</h1>
          <p className="text-sm text-muted-foreground">
            {gestao ? "Saldo de cada produto em cada local." : "Saldo da loja. Registre aqui um produto perdido ou quebrado."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/estoque/perdas/nova">
              <PackageX aria-hidden />
              Registrar perda
            </Link>
          </Button>
          {gestao && (
            <>
              <Button asChild variant="outline">
                <Link href="/estoque/contagens">
                  <ClipboardList aria-hidden />
                  Contagem
                </Link>
              </Button>
              <Button asChild>
                <Link href="/estoque/entradas/nova">
                  <PackagePlus aria-hidden />
                  Nova entrada
                </Link>
              </Button>
            </>
          )}
        </div>
      </header>

      {gestao && r && (
        <dl className="grid gap-3 sm:grid-cols-4">
          <Numero rotulo="Unidades em estoque" valor={String(r.unidades)} />
          <Numero rotulo="Valor ao custo" valor={formatarMoeda(Number(r.valor))} />
          <Numero rotulo="Abaixo do mínimo" valor={String(r.abaixo_minimo)} alerta={Number(r.abaixo_minimo) > 0} />
          <Numero rotulo="Saldos negativos" valor={String(r.negativos)} alerta={Number(r.negativos) > 0} />
        </dl>
      )}
      {gestao && r && Number(r.sem_custo) > 0 && (
        <p className="flex items-start gap-2 rounded-md bg-warning-bg px-3 py-2 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          {r.sem_custo} {Number(r.sem_custo) === 1 ? "produto com saldo está" : "produtos com saldo estão"} sem custo e fora do valor do
          estoque. Informe o custo numa entrada ou no cadastro.
        </p>
      )}
      {gestao && r && !r.contado && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-info-bg px-3 py-2 text-sm">
          <p>O estoque ainda não foi contado. Comece pela contagem inicial: pela planilha ou bipando os produtos.</p>
          <Button asChild size="sm" variant="outline">
            <Link href="/estoque/contagens">Contar o estoque inicial</Link>
          </Button>
        </div>
      )}

      <FiltrosEstoque termo={termo} marca={marca} tipo={tipo} situacao={situacao} marcas={marcas.map((m) => ({ id: m.id, nome: m.nome }))} />

      {lista.error || erroLocais ? (
        <EstadoErro titulo="Não foi possível carregar o estoque." />
      ) : !linhas.length ? (
        filtrando ? (
          <EstadoVazio titulo={termo ? `Nada encontrado para "${termo}"` : "Nenhum produto com estes filtros"} descricao="Confira o termo ou os filtros." />
        ) : (
          <EstadoVazio
            titulo="Nenhum produto no estoque"
            descricao={gestao ? "Cadastre produtos e faça a contagem inicial ou uma entrada." : "O dono ou o gerente ainda não lançou o estoque."}
            acao={
              gestao ? (
                <Button asChild variant="outline">
                  <Link href="/produtos">Ir para produtos</Link>
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <Card className="shadow-card">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  {colunas.map((l) => (
                    <TableHead key={l.id} className="text-right">
                      {l.nome}
                    </TableHead>
                  ))}
                  {colunas.length > 1 && <TableHead className="text-right">Total</TableHead>}
                  <TableHead className="text-right">Mínimo</TableHead>
                  {gestao && <TableHead className="text-right">Custo médio</TableHead>}
                  {gestao && <TableHead className="text-right">Valor</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.map((v) => {
                  const saldos = v.saldos as Record<string, number>;
                  const qtd = Number(v.quantidade);
                  const abaixo = v.minimo !== null && qtd < v.minimo;
                  return (
                    <TableRow key={v.variacao_id}>
                      <TableCell>
                        {gestao ? (
                          <Link href={`/estoque/${v.variacao_id}`} className="font-medium hover:underline">
                            {v.produto} · {v.variacao}
                          </Link>
                        ) : (
                          <p className="font-medium">
                            {v.produto} · {v.variacao}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {[v.marca, v.ean ?? v.codigo].filter(Boolean).join(" · ")}
                          {!v.ativo && " · Inativo"}
                        </p>
                      </TableCell>
                      {colunas.map((l) => {
                        const s = saldos[l.id] ?? 0;
                        return (
                          <TableCell key={l.id} className={s < 0 ? "text-right font-medium text-destructive tabular-nums" : "text-right tabular-nums"}>
                            {s}
                          </TableCell>
                        );
                      })}
                      {colunas.length > 1 && <TableCell className="text-right font-medium tabular-nums">{qtd}</TableCell>}
                      <TableCell className="text-right tabular-nums">
                        {v.minimo === null ? (
                          <span className="text-muted-foreground">—</span>
                        ) : abaixo ? (
                          <Badge variant="outline" className="border-warning/40 bg-warning-bg text-warning">
                            {v.minimo} · abaixo
                          </Badge>
                        ) : (
                          v.minimo
                        )}
                      </TableCell>
                      {gestao && (
                        <TableCell className="text-right tabular-nums">
                          {v.custo === null ? <span className="text-muted-foreground">sem custo</span> : formatarMoeda(Number(v.custo))}
                        </TableCell>
                      )}
                      {gestao && (
                        <TableCell className="text-right tabular-nums">
                          {v.custo === null || qtd <= 0 ? "—" : formatarMoeda(qtd * Number(v.custo))}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
              <span>
                {total} {total === 1 ? "produto" : "produtos"}
              </span>
              {total > POR_PAGINA && (
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    {pagina > 1 ? <Link href={parametros(pagina - 1)}>Anterior</Link> : <span>Anterior</span>}
                  </Button>
                  <span>
                    Página {pagina} de {Math.ceil(total / POR_PAGINA)}
                  </span>
                  <Button asChild variant="outline" size="sm">
                    {pagina * POR_PAGINA < total ? <Link href={parametros(pagina + 1)}>Próxima</Link> : <span>Próxima</span>}
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
