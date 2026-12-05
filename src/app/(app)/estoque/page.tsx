import { Suspense } from "react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, ArrowRight, Boxes, ClipboardList, Info, MapPin, PackagePlus, PackageX, TrendingDown, Wallet, type LucideIcon } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { GENEROS, TIPOS } from "@/lib/catalogo";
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

// Indicador no padrão do Início: rótulo com ícone, número grande e leve, atalho opcional.
function Numero({ rotulo, valor, icone: Icone, alerta, acao }: { rotulo: string; valor: string; icone: LucideIcon; alerta?: boolean; acao?: ReactNode }) {
  return (
    <div className="cartao-elevavel flex flex-col gap-1 rounded-xl border bg-card px-4 py-3.5 shadow-card">
      <dt className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        {rotulo}
        <span className={`flex size-7 items-center justify-center rounded-lg ${alerta ? "bg-warning-bg text-warning" : "bg-subtle text-muted-foreground"}`}>
          <Icone className="size-[15px]" strokeWidth={1.75} aria-hidden />
        </span>
      </dt>
      <dd className={`font-heading text-[22px] leading-tight font-medium tracking-tight tabular-nums sm:text-[26px] ${alerta ? "text-warning" : ""}`}>{valor}</dd>
      {acao && <dd className="mt-auto pt-0.5 text-xs">{acao}</dd>}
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
  const genero = primeiro(busca.genero) in GENEROS ? primeiro(busca.genero) : "";
  const situacao = primeiro(busca.situacao);
  const pagina = Math.max(1, Number(primeiro(busca.pagina)) || 1);

  const supabase = await criarClienteServidor();
  const [lista, resumo, { marcas }, { locais, erro: erroLocais }] = await Promise.all([
    supabase.rpc("buscar_estoque", {
      p_termo: termo || undefined,
      p_marca: /^[0-9a-f-]{36}$/i.test(marca) ? marca : undefined,
      p_tipo: tipo in TIPOS ? tipo : undefined,
      p_genero: genero || undefined,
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
  const filtrando = Boolean(termo || marca || tipo || genero || situacao);
  const parametros = (n: number) => {
    const p = new URLSearchParams();
    if (termo) p.set("q", termo);
    if (marca) p.set("marca", marca);
    if (tipo) p.set("tipo", tipo);
    if (genero) p.set("genero", genero);
    if (situacao) p.set("situacao", situacao);
    p.set("pagina", String(n));
    return `/estoque?${p}`;
  };

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Saldos</h1>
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
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Numero rotulo="Unidades em estoque" valor={Number(r.unidades).toLocaleString("pt-BR")} icone={Boxes} />
          <Numero
            rotulo="Valor ao custo"
            valor={formatarMoeda(Number(r.valor))}
            icone={Wallet}
            acao={
              <Link href="/relatorios?aba=valor" className="inline-flex items-center gap-1 text-primary hover:underline">
                Ver por marca e local <ArrowRight className="size-3" aria-hidden />
              </Link>
            }
          />
          <Numero
            rotulo="Abaixo do mínimo"
            valor={String(r.abaixo_minimo)}
            icone={TrendingDown}
            alerta={Number(r.abaixo_minimo) > 0}
            acao={
              <Link href="/relatorios?aba=recompra" className="inline-flex items-center gap-1 text-primary hover:underline">
                Ver recompra <ArrowRight className="size-3" aria-hidden />
              </Link>
            }
          />
          <Numero
            rotulo="Saldos negativos"
            valor={String(r.negativos)}
            icone={AlertTriangle}
            alerta={Number(r.negativos) > 0}
            acao={
              Number(r.negativos) > 0 ? (
                <Link href="/estoque?situacao=negativo" className="inline-flex items-center gap-1 text-primary hover:underline">
                  Mostrar só esses <ArrowRight className="size-3" aria-hidden />
                </Link>
              ) : undefined
            }
          />
        </dl>
      )}
      {gestao && r && Number(r.sem_custo) > 0 && (
        <p className="flex items-start gap-2.5 rounded-xl border border-warning/25 bg-warning-bg px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          {r.sem_custo} {Number(r.sem_custo) === 1 ? "produto com saldo está" : "produtos com saldo estão"} sem custo e fora do valor do
          estoque. Informe o custo numa entrada ou no cadastro.
        </p>
      )}
      {gestao && r && !r.contado && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-info/20 bg-info-bg px-4 py-3 text-sm">
          <p className="flex items-start gap-2.5">
            <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />O estoque ainda não foi contado. Comece pela contagem inicial: pela planilha ou bipando os produtos.</p>
          <Button asChild size="sm" variant="outline">
            <Link href="/estoque/contagens">Contar o estoque inicial</Link>
          </Button>
        </div>
      )}

      <FiltrosEstoque termo={termo} marca={marca} tipo={tipo} genero={genero} situacao={situacao} marcas={marcas.map((m) => ({ id: m.id, nome: m.nome }))} />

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
        <div className="overflow-hidden rounded-xl border bg-card shadow-card">
          <div className="px-2 py-1">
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
                          <TableCell key={l.id} className={`text-right tabular-nums ${s < 0 ? "font-medium text-destructive" : s === 0 ? "text-muted-foreground" : ""}`}>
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
                          {v.custo === null ? <span className="rounded-full bg-subtle px-2 py-0.5 text-xs text-muted-foreground">sem custo</span> : formatarMoeda(Number(v.custo))}
                        </TableCell>
                      )}
                      {gestao && (
                        <TableCell className="text-right tabular-nums">
                          {v.custo === null || qtd <= 0 ? <span className="text-muted-foreground">—</span> : formatarMoeda(qtd * Number(v.custo))}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-subtle/40 px-4 py-3 text-sm text-muted-foreground">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="tabular-nums">
                {total} {total === 1 ? "produto" : "produtos"}
              </span>
              {sessao.papel === "dono" && (
                <Link href="/configuracoes/locais" className="inline-flex items-center gap-1 hover:text-foreground">
                  <MapPin className="size-3.5" aria-hidden />
                  Gerenciar locais
                </Link>
              )}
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
        </div>
      )}
    </>
  );
}
