"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Info, Loader2, Minus, Plus, RotateCw, Search, Send, ShoppingBag, Trash2 } from "lucide-react";
import { EstadoVazio } from "@/components/estados";
import { Campo } from "@/components/formulario";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { CONCENTRACOES, GENEROS, TIPOS } from "@/lib/catalogo";
import { formatarMoeda } from "@/lib/formatos";
import {
  ORDENS,
  SALDO_TEXTO,
  VOLUMES,
  quantidadeNoCarrinho,
  type CartaoVitrine,
  type Carrinho,
  type FiltrosVitrine,
  type PaginaVitrine,
  type TamanhoVitrine,
} from "@/lib/vitrine";
import { alterarItem, carregarPagina, incluirNaVenda, limparCarrinho, mandarParaCaixa } from "./actions";
import { FormularioFiltro } from "@/components/formulario-filtro";

const TODOS = "todos";
const TIPOS_VITRINE = { ...TIPOS, kit: "Kit" };

export function Vitrine({
  filtros,
  inicial,
  carrinhoInicial,
  caixaAberto,
  marcas,
  gestao,
}: {
  filtros: FiltrosVitrine;
  inicial: PaginaVitrine;
  carrinhoInicial: Carrinho | null;
  caixaAberto: boolean;
  marcas: { id: string; nome: string }[];
  gestao: boolean;
}) {
  const [cartoes, setCartoes] = useState(inicial.itens);
  const [temMais, setTemMais] = useState(inicial.tem_mais);
  const [pagina, setPagina] = useState(0);
  const [carregando, setCarregando] = useState(false);
  const [erroPagina, setErroPagina] = useState(false);
  const [carrinho, setCarrinho] = useState(carrinhoInicial);
  const [incluindo, setIncluindo] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // EAN ou código exato na busca abre o produto direto.
  const [detalhe, setDetalhe] = useState<CartaoVitrine | null>(() => (filtros.q && inicial.itens[0]?.exato ? inicial.itens[0] : null));
  const [painel, setPainel] = useState<"itens" | "mandar" | null>(null);
  const fim = useRef<HTMLDivElement>(null);
  const filtrado = Boolean(
    filtros.q || filtros.marca || filtros.tipo || filtros.genero || filtros.concentracao || filtros.volume || filtros.preco_min || filtros.preco_max || filtros.estoque,
  );

  const proxima = useCallback(async () => {
    if (carregando || !temMais) return;
    setCarregando(true);
    setErroPagina(false);
    try {
      const r = await carregarPagina(filtros, pagina + 1);
      if (r.erro) throw new Error(r.erro);
      setCartoes((lista) => [...lista, ...r.itens.filter((n) => !lista.some((c) => c.id === n.id))]);
      setTemMais(r.tem_mais);
      setPagina((p) => p + 1);
    } catch {
      setErroPagina(true);
    } finally {
      setCarregando(false);
    }
  }, [carregando, temMais, filtros, pagina]);

  // Rolagem até o fim: carrega a próxima página quando o fim da lista aparece.
  useEffect(() => {
    const alvo = fim.current;
    if (!alvo || !temMais || erroPagina) return;
    const observador = new IntersectionObserver((e) => e[0]?.isIntersecting && void proxima(), { rootMargin: "600px" });
    observador.observe(alvo);
    return () => observador.disconnect();
  }, [proxima, temMais, erroPagina]);

  async function incluir(t: TamanhoVitrine) {
    if (incluindo) return;
    setIncluindo(t.id);
    setAviso(null);
    try {
      const r = await incluirNaVenda(t.id);
      if (r.erro) setAviso(r.erro);
      else setCarrinho(r.carrinho ?? null);
    } catch {
      setAviso("Sem conexão. Tente de novo.");
    } finally {
      setIncluindo(null);
    }
  }

  const acoesTamanho = { carrinho, caixaAberto, incluindo, incluir };

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl">Vitrine</h1>
          <p className="text-sm text-muted-foreground">Os mais vendidos primeiro. Role para ver todo o catálogo.</p>
        </div>
      </header>

      <Filtros filtros={filtros} marcas={marcas} filtrado={filtrado} />

      <BarraVenda carrinho={carrinho} caixaAberto={caixaAberto} aviso={aviso} aoVer={() => setPainel("itens")} aoMandar={() => setPainel("mandar")} />

      {!cartoes.length ? (
        filtrado ? (
          <EstadoVazio
            titulo="Nenhum produto com esses filtros"
            acao={
              <Button asChild variant="outline">
                <Link href="/vitrine">Limpar filtros</Link>
              </Button>
            }
          />
        ) : (
          <EstadoVazio
            titulo="Nenhum produto na vitrine"
            descricao="Entram aqui os produtos ativos e com preço."
            acao={
              gestao ? (
                <Button asChild variant="outline">
                  <Link href="/produtos">Ir para Produtos</Link>
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {inicial.total} {inicial.total === 1 ? "produto" : "produtos"}
            {filtrado ? " com esses filtros" : ""}.
          </p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {cartoes.map((c) => (
              <li key={c.id}>
                <Cartao cartao={c} aoAbrir={() => setDetalhe(c)} {...acoesTamanho} />
              </li>
            ))}
          </ul>
          <div ref={fim} aria-live="polite">
            {carregando && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-label="Carregando mais produtos">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-[3/4] w-full" />
                ))}
              </div>
            )}
            {erroPagina && (
              <div role="alert" className="flex flex-col items-center gap-2 py-6 text-sm">
                <span className="flex items-center gap-2 text-destructive">
                  <AlertCircle className="size-4" aria-hidden />
                  Não foi possível carregar mais produtos.
                </span>
                <Button variant="outline" size="sm" onClick={() => void proxima()}>
                  <RotateCw aria-hidden />
                  Tentar de novo
                </Button>
              </div>
            )}
            {!temMais && !carregando && <p className="py-6 text-center text-sm text-muted-foreground">Você viu todos os produtos.</p>}
          </div>
        </>
      )}

      <Detalhe cartao={detalhe} aoFechar={() => setDetalhe(null)} {...acoesTamanho} />
      <PainelItens aberto={painel === "itens"} aoFechar={() => setPainel(null)} carrinho={carrinho} aoMudar={setCarrinho} />
      <PainelMandar aberto={painel === "mandar"} aoFechar={() => setPainel(null)} aoEnviar={() => setCarrinho(null)} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Filtros: formulário GET, para a visão ficar no endereço da página.
// ---------------------------------------------------------------------------
function Filtros({ filtros, marcas, filtrado }: { filtros: FiltrosVitrine; marcas: { id: string; nome: string }[]; filtrado: boolean }) {
  const [v, setV] = useState({
    marca: filtros.marca || TODOS,
    tipo: filtros.tipo || TODOS,
    genero: filtros.genero || TODOS,
    concentracao: filtros.concentracao || TODOS,
    volume: filtros.volume || TODOS,
    ordem: filtros.ordem,
    estoque: filtros.estoque,
  });
  const lista = (id: string, rotulo: string, chave: keyof typeof v, opcoes: Record<string, string>, todos: string, largura = "w-40") => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <input type="hidden" name={chave} value={v[chave] === TODOS ? "" : String(v[chave])} />
      <Select value={String(v[chave])} onValueChange={(x) => setV((s) => ({ ...s, [chave]: x }))}>
        <SelectTrigger id={id} className={`h-9 ${largura}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {todos && <SelectItem value={TODOS}>{todos}</SelectItem>}
          {Object.entries(opcoes).map(([k, nome]) => (
            <SelectItem key={k} value={k}>
              {nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
  return (
    <FormularioFiltro action="/vitrine" cartao role="search">
      <div className="col-span-2 space-y-1.5 sm:min-w-56 sm:flex-1">
        <Label htmlFor="q">Buscar</Label>
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-texto-suave" aria-hidden />
          <Input id="q" name="q" defaultValue={filtros.q} placeholder="Nome, marca, código ou EAN" className="h-9 pl-8" maxLength={100} autoComplete="off" />
        </div>
      </div>
      {lista("filtro-marca", "Marca", "marca", Object.fromEntries(marcas.map((m) => [m.id, m.nome])), "Todas")}
      {lista("filtro-tipo", "Tipo", "tipo", TIPOS_VITRINE, "Todos")}
      {lista("filtro-genero", "Gênero", "genero", GENEROS, "Todos", "w-36")}
      {lista("filtro-concentracao", "Concentração", "concentracao", CONCENTRACOES, "Todas")}
      {lista("filtro-volume", "Volume", "volume", VOLUMES, "Todos", "w-36")}
      <div className="space-y-1.5">
        <Label htmlFor="preco_min">Preço de (R$)</Label>
        <Input id="preco_min" name="preco_min" inputMode="decimal" defaultValue={filtros.preco_min} className="h-9 w-24" maxLength={9} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="preco_max">até (R$)</Label>
        <Input id="preco_max" name="preco_max" inputMode="decimal" defaultValue={filtros.preco_max} className="h-9 w-24" maxLength={9} />
      </div>
      {lista("filtro-ordem", "Ordem", "ordem", ORDENS, "", "w-40")}
      <div className="flex h-9 items-center gap-2">
        {v.estoque && <input type="hidden" name="estoque" value="1" />}
        <Checkbox id="estoque" checked={v.estoque} onCheckedChange={(x) => setV((s) => ({ ...s, estoque: x === true }))} />
        <Label htmlFor="estoque" className="font-normal">
          Só com estoque
        </Label>
      </div>
      <Button type="submit" variant="outline" className="h-9">
        Filtrar
      </Button>
      {filtrado && (
        <Button asChild variant="ghost" className="h-9">
          <Link href="/vitrine">Limpar filtros</Link>
        </Button>
      )}
    </FormularioFiltro>
  );
}

// ---------------------------------------------------------------------------
// Barra da venda, fixa no topo enquanto a tela rola.
// ---------------------------------------------------------------------------
function BarraVenda({
  carrinho,
  caixaAberto,
  aviso,
  aoVer,
  aoMandar,
}: {
  carrinho: Carrinho | null;
  caixaAberto: boolean;
  aviso: string | null;
  aoVer: () => void;
  aoMandar: () => void;
}) {
  if (!caixaAberto)
    return (
      <p role="status" className="flex items-center gap-2 rounded-xl border border-info/20 bg-info-bg px-4 py-3 text-sm">
        <Info className="size-4 shrink-0 text-info" aria-hidden />
        Caixa fechado: a vitrine serve para consulta. Abra o caixa para vender.
        <Link href="/caixa" className="font-medium underline">
          Ir para o Caixa
        </Link>
      </p>
    );
  return (
    // Barra fixa ao rolar: camada flutuante, em vidro, logo abaixo da barra superior.
    <div className="sticky top-[4.25rem] z-20 space-y-2">
      <div className="vidro-flutuante flex flex-wrap items-center justify-between gap-2 rounded-xl bg-(--glass-claro) px-4 py-2.5">
        <p className="flex items-center gap-2 text-sm" aria-live="polite">
          <ShoppingBag className="size-4 text-muted-foreground" aria-hidden />
          {carrinho?.unidades ? (
            <>
              <span className="font-medium">
                Venda: {carrinho.unidades} {carrinho.unidades === 1 ? "item" : "itens"}
              </span>
              <span className="tabular-nums">{formatarMoeda(carrinho.total)}</span>
            </>
          ) : (
            <span className="text-muted-foreground">Nenhum item na venda. Use “Incluir” nos produtos.</span>
          )}
        </p>
        {Boolean(carrinho?.unidades) && carrinho && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={aoVer}>
              Ver itens
            </Button>
            <Button size="sm" variant="outline" onClick={aoMandar}>
              <Send aria-hidden />
              Mandar para o caixa
            </Button>
            <Button size="sm" asChild>
              <Link href={`/pdv?carrinho=${carrinho.id}`}>Ir para o PDV</Link>
            </Button>
          </div>
        )}
      </div>
      {aviso && (
        <p role="alert" className="flex items-center gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" aria-hidden />
          {aviso}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cartão e detalhe
// ---------------------------------------------------------------------------
type AcoesTamanho = {
  carrinho: Carrinho | null;
  caixaAberto: boolean;
  incluindo: string | null;
  incluir: (t: TamanhoVitrine) => void;
};

function Foto({ cartao, className }: { cartao: CartaoVitrine; className?: string }) {
  if (cartao.foto)
    // Foto do bucket privado, por link assinado: o otimizador de imagem do Next não alcança.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={cartao.foto} alt={cartao.nome} loading="lazy" className={`size-full object-cover ${className ?? ""}`} />;
  return (
    <div className={`flex size-full items-center justify-center bg-muted font-heading text-4xl text-texto-suave ${className ?? ""}`} aria-hidden>
      {(cartao.marca ?? cartao.nome).trim().charAt(0).toUpperCase()}
    </div>
  );
}

function Selos({ cartao }: { cartao: CartaoVitrine }) {
  return (
    <div className="absolute top-2 left-2 flex flex-wrap gap-1">
      {cartao.mais_vendido && <Badge className="bg-primary text-primary-foreground">Mais vendido</Badge>}
      {cartao.tipo === "kit" && <Badge variant="secondary">Kit</Badge>}
      {cartao.esgotado && (
        <Badge variant="outline" className="border-warning/40 bg-warning-bg text-warning">
          Esgotado
        </Badge>
      )}
    </div>
  );
}

function subtitulo(c: CartaoVitrine) {
  return [c.marca, c.concentracao ? CONCENTRACOES[c.concentracao as keyof typeof CONCENTRACOES] : null].filter(Boolean).join(" · ");
}

function Cartao({ cartao, aoAbrir, ...acoes }: { cartao: CartaoVitrine; aoAbrir: () => void } & AcoesTamanho) {
  return (
    <article className="cartao-elevavel flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-card">
      <button type="button" onClick={aoAbrir} className="group text-left focus-visible:outline-none" aria-label={`Ver ${cartao.nome}`}>
        <div className={`relative aspect-square overflow-hidden ${cartao.esgotado ? "opacity-60" : ""}`}>
          <Foto cartao={cartao} />
          <Selos cartao={cartao} />
        </div>
        <div className="px-3 pt-2">
          {subtitulo(cartao) && <p className="truncate text-xs text-muted-foreground">{subtitulo(cartao)}</p>}
          <h2 className="line-clamp-2 text-sm font-medium group-hover:underline group-focus-visible:underline">{cartao.nome}</h2>
        </div>
      </button>
      <ul className="mt-auto space-y-1.5 px-3 pt-2 pb-3">
        {cartao.tamanhos.map((t) => (
          <LinhaTamanho key={t.id} tamanho={t} {...acoes} compacta />
        ))}
      </ul>
    </article>
  );
}

function LinhaTamanho({ tamanho: t, carrinho, caixaAberto, incluindo, incluir, compacta }: { tamanho: TamanhoVitrine; compacta?: boolean } & AcoesTamanho) {
  const naVenda = quantidadeNoCarrinho(carrinho, t.id);
  const desligado = !caixaAberto || t.saldo === 0 || incluindo !== null;
  const motivo = !caixaAberto ? "Abra o caixa para vender" : t.saldo === 0 ? "Esgotado" : undefined;
  return (
    <li className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="truncate text-sm">
          {t.nome && <span className="text-muted-foreground">{t.nome} · </span>}
          <span className="font-medium tabular-nums">{formatarMoeda(t.preco)}</span>
        </p>
        <p className={t.saldo === 0 ? "text-xs text-warning" : t.saldo === 1 ? "text-xs text-warning" : "text-xs text-muted-foreground"}>
          {SALDO_TEXTO[t.saldo]}
          {naVenda > 0 && <span className="ml-1 font-medium text-success">· ✓ {naVenda} na venda</span>}
        </p>
      </div>
      <Button
        type="button"
        size={compacta ? "icon-sm" : "sm"}
        variant={naVenda ? "secondary" : "default"}
        disabled={desligado}
        title={motivo ?? "Incluir na venda"}
        onClick={() => incluir(t)}
      >
        {incluindo === t.id ? <Loader2 className="animate-spin" aria-hidden /> : naVenda ? <Check aria-hidden /> : <Plus aria-hidden />}
        <span className={compacta ? "sr-only" : undefined}>{incluindo === t.id ? "Incluindo…" : `Incluir ${t.nome || ""} na venda`.trim()}</span>
      </Button>
    </li>
  );
}

function Detalhe({ cartao, aoFechar, ...acoes }: { cartao: CartaoVitrine | null; aoFechar: () => void } & AcoesTamanho) {
  return (
    <Dialog open={Boolean(cartao)} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="sm:max-w-2xl">
        {cartao && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="relative aspect-square overflow-hidden rounded-md border">
              <Foto cartao={cartao} />
              <Selos cartao={cartao} />
            </div>
            <div className="space-y-3">
              <DialogHeader>
                {subtitulo(cartao) && <p className="text-sm text-muted-foreground">{subtitulo(cartao)}</p>}
                <DialogTitle className="font-heading text-xl">{cartao.nome}</DialogTitle>
                <DialogDescription>
                  {[TIPOS_VITRINE[cartao.tipo as keyof typeof TIPOS_VITRINE], cartao.genero ? GENEROS[cartao.genero as keyof typeof GENEROS] : null]
                    .filter(Boolean)
                    .join(" · ")}
                </DialogDescription>
              </DialogHeader>
              {cartao.descricao && <p className="text-sm whitespace-pre-line">{cartao.descricao}</p>}
              <ul className="space-y-2 border-t pt-3">
                {cartao.tamanhos.map((t) => (
                  <LinhaTamanho key={t.id} tamanho={t} {...acoes} />
                ))}
              </ul>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Itens da venda e mandar para o caixa
// ---------------------------------------------------------------------------
function PainelItens({
  aberto,
  aoFechar,
  carrinho,
  aoMudar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  carrinho: Carrinho | null;
  aoMudar: (c: Carrinho | null) => void;
}) {
  const [salvando, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  function mudar(item: number, quantidade: number) {
    setErro(null);
    iniciar(async () => {
      const r = await alterarItem(item, quantidade).catch(() => ({ erro: "Sem conexão. Tente de novo.", carrinho: undefined }));
      if (r.erro) return setErro(r.erro);
      aoMudar(r.carrinho ?? null);
      if (!r.carrinho) aoFechar();
    });
  }
  function limpar() {
    setErro(null);
    iniciar(async () => {
      const r = await limparCarrinho().catch(() => ({ erro: "Sem conexão. Tente de novo." }));
      if (r.erro) return setErro(r.erro);
      aoMudar(null);
      aoFechar();
    });
  }
  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Itens da venda</DialogTitle>
          <DialogDescription>O preço é conferido de novo no PDV.</DialogDescription>
        </DialogHeader>
        {carrinho && (
          <div className="space-y-3">
            <ul className="divide-y">
              {carrinho.itens.map((i) => (
                <li key={i.item_id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm">{i.descricao}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {i.quantidade} × {formatarMoeda(i.preco)} = {formatarMoeda(i.quantidade * i.preco)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="icon-sm" variant="outline" disabled={salvando} onClick={() => mudar(i.item_id, i.quantidade - 1)} title="Tirar um">
                      <Minus aria-hidden />
                      <span className="sr-only">Tirar um</span>
                    </Button>
                    <span className="w-6 text-center text-sm tabular-nums">{i.quantidade}</span>
                    <Button size="icon-sm" variant="outline" disabled={salvando} onClick={() => mudar(i.item_id, i.quantidade + 1)} title="Pôr mais um">
                      <Plus aria-hidden />
                      <span className="sr-only">Pôr mais um</span>
                    </Button>
                    <Button size="icon-sm" variant="ghost" disabled={salvando} onClick={() => mudar(i.item_id, 0)} title="Tirar da venda">
                      <Trash2 aria-hidden />
                      <span className="sr-only">Tirar da venda</span>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <p className="flex justify-between border-t pt-2 font-medium">
              <span>Total</span>
              <span className="tabular-nums">{formatarMoeda(carrinho.total)}</span>
            </p>
            {erro && (
              <p role="alert" className="text-sm text-destructive">
                {erro}
              </p>
            )}
            <div className="flex flex-wrap justify-between gap-2">
              <Button variant="ghost" disabled={salvando} onClick={limpar}>
                Esvaziar venda
              </Button>
              <Button asChild>
                <Link href={`/pdv?carrinho=${carrinho.id}`}>Ir para o PDV</Link>
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PainelMandar({ aberto, aoFechar, aoEnviar }: { aberto: boolean; aoFechar: () => void; aoEnviar: () => void }) {
  const [referencia, setReferencia] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [enviando, iniciar] = useTransition();
  const router = useRouter();
  function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await mandarParaCaixa(referencia).catch(() => ({ erro: "Sem conexão. Tente de novo." }));
      if (r.erro) return setErro(r.erro);
      setEnviado(true);
      setReferencia("");
      aoEnviar();
      router.refresh();
    });
  }
  return (
    <Dialog
      open={aberto}
      onOpenChange={(a) => {
        if (a) return;
        setEnviado(false);
        setErro(null);
        aoFechar();
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-heading">Mandar para o caixa</DialogTitle>
          <DialogDescription>A venda aparece no PDV em “Vendas esperando”. Você fica como vendedor.</DialogDescription>
        </DialogHeader>
        {enviado ? (
          <div className="space-y-3">
            <p role="status" className="flex items-center gap-2 rounded-xl border border-success/20 bg-success-bg px-4 py-3 text-sm text-success">
              <Check className="size-4 shrink-0" aria-hidden />
              Venda mandada para o caixa.
            </p>
            <Button className="w-full" variant="outline" onClick={aoFechar}>
              Continuar na vitrine
            </Button>
          </div>
        ) : (
          <form onSubmit={enviar} className="space-y-4" noValidate>
            <Campo id="referencia" rotulo="Para o caixa reconhecer (opcional)" erro={erro ?? undefined}>
              <Input
                id="referencia"
                value={referencia}
                maxLength={60}
                placeholder="Ex.: Maria, blusa azul"
                onChange={(e) => setReferencia(e.target.value)}
                autoComplete="off"
              />
            </Campo>
            <Button type="submit" className="w-full" disabled={enviando}>
              {enviando ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
              {enviando ? "Enviando…" : "Mandar"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
