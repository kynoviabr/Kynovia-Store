import { Suspense } from "react";
import Link from "next/link";
import { FileSpreadsheet, Gift, ImageOff, Info, Plus } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CONCENTRACOES, TIPOS } from "@/lib/catalogo";
import { formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarMarcas, urlsDasFotos } from "./dados";
import { DialogoMarcas, FiltrosProdutos } from "./componentes";

const POR_PAGINA = 50;

type Busca = Awaited<PageProps<"/produtos">["searchParams"]>;
const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function PaginaProdutos({ searchParams }: PageProps<"/produtos">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirLoja();
  const busca = await searchParams;
  const podeEditar = sessao.papel !== "caixa";
  const termo = primeiro(busca.q).slice(0, 100);
  const marca = primeiro(busca.marca);
  const tipo = primeiro(busca.tipo);
  const situacao = podeEditar ? primeiro(busca.situacao) || "ativos" : "ativos";
  const pagina = Math.max(1, Number(primeiro(busca.pagina)) || 1);

  const supabase = await criarClienteServidor();
  const [lista, { marcas }, { data: loja }] = await Promise.all([
    supabase.rpc("buscar_catalogo", {
      p_termo: termo || undefined,
      p_marca: /^[0-9a-f-]{36}$/i.test(marca) ? marca : undefined,
      p_tipo: tipo in TIPOS ? tipo : undefined,
      p_situacao: ["ativos", "inativos", "todos"].includes(situacao) ? situacao : "ativos",
      p_limite: POR_PAGINA,
      p_inicio: (pagina - 1) * POR_PAGINA,
    }),
    carregarMarcas(),
    supabase.from("lojas").select("estado").maybeSingle(),
  ]);

  const produtos = lista.data ?? [];
  const total = Number(produtos[0]?.total ?? 0);
  const fotos = await urlsDasFotos(produtos.map((p) => p.foto_path));
  const filtrando = Boolean(termo || marca || tipo || situacao !== "ativos");
  const parametros = (n: number) => {
    const p = new URLSearchParams();
    if (termo) p.set("q", termo);
    if (marca) p.set("marca", marca);
    if (tipo) p.set("tipo", tipo);
    if (situacao !== "ativos") p.set("situacao", situacao);
    p.set("pagina", String(n));
    return `/produtos?${p}`;
  };

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">Produtos</h1>
          <p className="text-sm text-muted-foreground">
            {podeEditar ? "Cadastre produtos e volumes, ou importe uma planilha." : "Consulte produtos, preços e códigos."}
          </p>
        </div>
        {podeEditar && (
          <div className="flex flex-wrap gap-2">
            <DialogoMarcas marcas={marcas} />
            <Button asChild variant="outline">
              <Link href="/produtos/importar">
                <FileSpreadsheet aria-hidden />
                Importar planilha
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/produtos/kits/novo">
                <Gift aria-hidden />
                Novo kit
              </Link>
            </Button>
            <Button asChild>
              <Link href="/produtos/novo">
                <Plus aria-hidden />
                Novo produto
              </Link>
            </Button>
          </div>
        )}
      </header>

      {loja?.estado === "configurando" && sessao.papel === "dono" && (
        <div className="flex items-start gap-2 rounded-xl border border-info/20 bg-info-bg px-4 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            A loja ainda está em configuração.{" "}
            <Link href="/onboarding?etapa=6" className="font-medium underline">
              Voltar para o assistente
            </Link>
          </p>
        </div>
      )}

      <FiltrosProdutos
        termo={termo}
        marca={marca}
        tipo={tipo}
        situacao={situacao}
        marcas={marcas.map((m) => ({ id: m.id, nome: m.nome }))}
        podeVerInativos={podeEditar}
      />

      {lista.error ? (
        <EstadoErro titulo="Não foi possível carregar os produtos." />
      ) : !produtos.length ? (
        filtrando ? (
          <EstadoVazio
            titulo={termo ? `Nada encontrado para "${termo}"` : "Nenhum produto com estes filtros"}
            descricao={podeEditar ? "Confira o termo ou cadastre o produto." : "Confira o termo buscado."}
            acao={
              podeEditar ? (
                <Button asChild variant="outline">
                  <Link href="/produtos/novo">Cadastrar produto</Link>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <EstadoVazio
            titulo="Nenhum produto cadastrado"
            descricao={podeEditar ? "Cadastre um por um ou importe uma planilha." : "O dono ou o gerente ainda não cadastrou produtos."}
            acao={
              podeEditar ? (
                <div className="flex gap-2">
                  <Button asChild variant="outline">
                    <Link href="/produtos/importar">Importar planilha</Link>
                  </Button>
                  <Button asChild>
                    <Link href="/produtos/novo">Cadastrar produto</Link>
                  </Button>
                </div>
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
                  <TableHead className="w-14">
                    <span className="sr-only">Foto</span>
                  </TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Volumes e preços</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {produtos.map((p) => {
                  const variacoes = p.variacoes as { id: string; nome: string; ean: string | null; codigo: string; preco_venda: number | null; ativo: boolean }[];
                  const foto = p.foto_path ? fotos[p.foto_path] : null;
                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="flex size-10 items-center justify-center overflow-hidden rounded-md border bg-subtle">
                          {foto ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={foto} alt="" className="size-full object-cover" />
                          ) : (
                            <ImageOff className="size-4 text-texto-suave" aria-hidden />
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {podeEditar ? (
                          <Link href={p.tipo === "kit" ? `/produtos/kits/${p.id}` : `/produtos/${p.id}`} className="font-medium hover:underline">
                            {p.nome}
                          </Link>
                        ) : (
                          <p className="font-medium">{p.nome}</p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {[p.marca, p.concentracao ? CONCENTRACOES[p.concentracao as keyof typeof CONCENTRACOES] : null]
                            .filter(Boolean)
                            .join(" · ") || "Sem marca"}
                        </p>
                      </TableCell>
                      <TableCell>{p.tipo === "kit" ? "Kit" : (TIPOS[p.tipo as keyof typeof TIPOS] ?? p.tipo)}</TableCell>
                      <TableCell>
                        <ul className="flex flex-wrap gap-1.5">
                          {variacoes.map((v) => (
                            <li key={v.id}>
                              <Badge
                                variant="outline"
                                className={v.ativo ? "gap-1 font-normal" : "gap-1 font-normal text-muted-foreground line-through"}
                                title={[v.ean ? `EAN ${v.ean}` : null, `Código ${v.codigo}`, v.ativo ? null : "Inativa"]
                                  .filter(Boolean)
                                  .join(" · ")}
                              >
                                {v.nome}
                                <span className="font-medium">{v.preco_venda === null ? "sem preço" : formatarMoeda(v.preco_venda)}</span>
                                {!v.ativo && <span className="sr-only">(inativa)</span>}
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      </TableCell>
                      <TableCell>
                        {p.ativo ? (
                          <Badge variant="outline" className="border-success/40 bg-success-bg text-success">
                            Ativo
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground">
                            Inativo
                          </Badge>
                        )}
                      </TableCell>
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
                  <Button asChild variant="outline" size="sm" disabled={pagina <= 1}>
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
