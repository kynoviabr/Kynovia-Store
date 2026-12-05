import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  PackageMinus,
  PackageSearch,
  Receipt,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  UserRound,
  Wallet,
  Mail,
} from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MOTIVOS_PERDA } from "@/lib/estoque";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { formatarPct, hojeSP, somarDias, variacaoPct, type Painel, type PainelCaixa } from "@/lib/painel";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { BotaoAtualizar, GraficoVendas } from "./componentes";

// Início: painel do dono e do gerente, ou o Início simples do caixa (M8).
export default function PaginaInicio() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Suspense fallback={<Esqueleto />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

function Esqueleto() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-md bg-muted" />
        ))}
      </div>
      <EstadoCarregando linhas={3} />
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  const supabase = await criarClienteServidor();
  const { data: loja, error: erroLoja } = await supabase.from("lojas").select("nome, estado").maybeSingle();
  if (erroLoja || !loja) return <EstadoErro titulo="Não foi possível carregar a loja." />;

  if (sessao.papel === "caixa") {
    const { data, error } = await supabase.rpc("painel_caixa");
    if (error || !data) return <EstadoErro titulo="Não foi possível carregar o início." />;
    return <InicioCaixa nome={loja.nome} dados={data as unknown as PainelCaixa} />;
  }

  // Ao abrir o painel no mês novo, as recorrentes geram a conta do mês (regra do M7).
  await supabase.rpc("gerar_recorrentes");
  const [{ data, error }, { data: uso }] = await Promise.all([supabase.rpc("painel"), supabase.rpc("uso_email")]);
  if (error || !data) return <EstadoErro titulo="Não foi possível montar o painel." />;
  return (
    <PainelDono
      nome={loja.nome}
      configurando={loja.estado !== "ativo"}
      dono={sessao.papel === "dono"}
      p={data as unknown as Painel}
      email={(uso as { usados: number; limite: number } | null) ?? null}
    />
  );
}

// ---------------------------------------------------------------------------
// Painel do dono e do gerente
// ---------------------------------------------------------------------------

const diaDaSemana = (data: string) =>
  new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${data}T12:00:00Z`));

// referencia: "quinta-feira passada" ou "mês anterior até hoje".
function Comparacao({ atual, anterior, referencia }: { atual: number; anterior: number; referencia: string }) {
  const texto = `contra ${referencia}`;
  const v = variacaoPct(atual, anterior);
  if (v === null)
    return (
      <span className="text-xs text-muted-foreground" title={`Sem vendas em ${referencia.replace(/^o /, "")}`}>
        Ainda sem base para comparar
      </span>
    );
  if (v === 0) return <span className="text-xs text-muted-foreground">Igual {referencia.startsWith("o ") ? `ao ${referencia.slice(2)}` : `a ${referencia}`}</span>;
  const Icone = v > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={v > 0 ? "inline-flex items-center gap-1 text-xs text-success" : "inline-flex items-center gap-1 text-xs text-destructive"}>
      <Icone className="size-3.5" aria-hidden />
      {v > 0 ? "+" : ""}
      {formatarPct(v)} {texto}
    </span>
  );
}

function Numero({ rotulo, valor, detalhe, children }: { rotulo: string; valor: string; detalhe?: string; children?: ReactNode }) {
  return (
    <div className="cartao-elevavel flex flex-col gap-1 rounded-xl border bg-card px-4 py-3.5 shadow-card">
      <dt className="text-xs font-medium text-muted-foreground">{rotulo}</dt>
      <dd className="font-heading text-[22px] leading-tight sm:text-[26px] font-medium tracking-tight tabular-nums">{valor}</dd>
      {detalhe && <dd className="-mt-0.5 text-xs text-muted-foreground tabular-nums">{detalhe}</dd>}
      <dd className="mt-auto pt-1">{children}</dd>
    </div>
  );
}

type ItemAtencao = { chave: string; icone: typeof Clock; texto: ReactNode; href: string; acao: string; grave?: boolean };

function PainelDono({
  nome,
  configurando,
  dono,
  p,
  email,
}: {
  nome: string;
  configurando: boolean;
  dono: boolean;
  p: Painel;
  email: { usados: number; limite: number } | null;
}) {
  const hoje = hojeSP();
  const semanaPassada = diaDaSemana(somarDias(hoje, -7));
  const a = p.atencao;
  const n = (x: number, um: string, varios: string) => `${x} ${x === 1 ? um : varios}`;

  const itens: ItemAtencao[] = [];
  if (p.checklist && !p.checklist.completo)
    itens.push({ chave: "config", icone: Clock, texto: "A configuração da loja não terminou.", href: "/onboarding", acao: dono ? "Continuar" : "Ver" });
  if (p.caixa?.esquecido)
    itens.push({ chave: "caixa", icone: Wallet, texto: `Caixa aberto desde ${formatarDataHora(p.caixa.aberto_em)}, sem fechamento.`, href: "/caixa", acao: "Fechar caixa", grave: true });
  if (a.perdas_pendentes > 0)
    itens.push({ chave: "perdas", icone: PackageMinus, texto: `${n(a.perdas_pendentes, "perda aguardando", "perdas aguardando")} aprovação.`, href: "/estoque/perdas", acao: "Decidir" });
  if (a.contas_vencidas.quantidade > 0)
    itens.push({
      chave: "vencidas",
      icone: Receipt,
      texto: `${n(a.contas_vencidas.quantidade, "conta vencida", "contas vencidas")}: ${formatarMoeda(Number(a.contas_vencidas.valor))}.`,
      href: "/despesas",
      acao: "Pagar",
      grave: true,
    });
  if (a.contas_semana.quantidade > 0)
    itens.push({
      chave: "semana",
      icone: Receipt,
      texto: `${n(a.contas_semana.quantidade, "conta vence", "contas vencem")} nos próximos 7 dias: ${formatarMoeda(Number(a.contas_semana.valor))}.`,
      href: "/despesas",
      acao: "Ver contas",
    });
  if (a.fiados_vencidos.quantidade > 0)
    itens.push({
      chave: "fiados",
      icone: UserRound,
      texto: `${n(a.fiados_vencidos.quantidade, "fiado vencido", "fiados vencidos")}: ${formatarMoeda(Number(a.fiados_vencidos.valor))} em aberto.`,
      href: "/fiado?situacao=vencidos",
      acao: "Ver clientes",
    });
  if (a.abaixo_minimo > 0)
    itens.push({ chave: "minimo", icone: PackageSearch, texto: `${n(a.abaixo_minimo, "produto abaixo", "produtos abaixo")} do mínimo.`, href: "/relatorios?aba=recompra", acao: "Ver recompra" });
  if (a.sem_custo_mes > 0)
    itens.push({
      chave: "custo",
      icone: AlertTriangle,
      texto: `${n(a.sem_custo_mes, "item vendido", "itens vendidos")} no mês sem custo. A margem e o DRE ficam maiores do que o real.`,
      href: "/relatorios?aba=margem",
      acao: "Ver margem",
    });

  // Limite mensal de e-mails (M5): avisa perto do fim e quando acaba.
  if (email && email.limite > 0 && email.usados >= email.limite * 0.9)
    itens.push({
      chave: "email",
      icone: Mail,
      texto:
        email.usados >= email.limite
          ? `O limite de ${email.limite.toLocaleString("pt-BR")} e-mails do mês acabou. Os recibos seguem pela impressão e pelo WhatsApp. Fale com a Kynovia para aumentar.`
          : `Já foram ${email.usados.toLocaleString("pt-BR")} de ${email.limite.toLocaleString("pt-BR")} e-mails do mês.`,
      href: "/vendas",
      acao: "Ver vendas",
      grave: email.usados >= email.limite,
    });

  const semVendas = p.mes.vendas === 0 && p.mes_anterior.vendas === 0 && p.grafico.every((d) => Number(d.total) === 0);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">{nome}</h1>
          <p className="text-sm text-muted-foreground">Como a loja está hoje. Valores vendidos no balcão, sem as vendas canceladas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <BotaoAtualizar />
          <Button asChild variant="outline" size="sm">
            <Link href="/dre">Ver DRE</Link>
          </Button>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
        <Numero rotulo="Vendido hoje" valor={formatarMoeda(Number(p.hoje.total))}>
          <Comparacao atual={Number(p.hoje.total)} anterior={Number(p.hoje_anterior.total)} referencia={`${semanaPassada} passada`} />
        </Numero>
        <Numero rotulo="Ticket médio de hoje" valor={formatarMoeda(Number(p.hoje.ticket))} detalhe={n(p.hoje.vendas, "venda", "vendas")}>
          <Comparacao atual={Number(p.hoje.ticket)} anterior={Number(p.hoje_anterior.ticket)} referencia={`${semanaPassada} passada`} />
        </Numero>
        <Numero rotulo="Vendido no mês" valor={formatarMoeda(Number(p.mes.total))} detalhe={n(p.mes.vendas, "venda", "vendas")}>
          <Comparacao atual={Number(p.mes.total)} anterior={Number(p.mes_anterior.total)} referencia="o mês anterior até hoje" />
        </Numero>
        <Numero rotulo="Lucro bruto do mês" valor={formatarMoeda(Number(p.mes.lucro_bruto))}>
          <Comparacao atual={Number(p.mes.lucro_bruto)} anterior={Number(p.mes_anterior.lucro_bruto)} referencia="o mês anterior até hoje" />
        </Numero>
        <Numero rotulo="Caixa" valor={p.caixa ? "Aberto" : "Fechado"}>
          <span className="text-xs text-muted-foreground">
            {p.caixa ? (
              `${formatarMoeda(Number(p.caixa.dinheiro))} esperados na gaveta`
            ) : (
              <Link href="/caixa" className="underline">
                Abrir caixa
              </Link>
            )}
          </span>
        </Numero>
      </dl>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">Precisa da sua atenção</CardTitle>
        </CardHeader>
        <CardContent>
          {itens.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-success">
              <CheckCircle2 className="size-4" aria-hidden />
              Tudo em dia.
            </p>
          ) : (
            <ul className="divide-y">
              {itens.map(({ chave, icone: Icone, texto, href, acao, grave }) => (
                <li key={chave} className="flex flex-wrap items-center gap-3 py-2">
                  <Icone className={grave ? "size-4 shrink-0 text-destructive" : "size-4 shrink-0 text-warning"} aria-hidden />
                  <span className="min-w-0 flex-1 text-sm">{texto}</span>
                  <Button asChild variant="ghost" size="sm">
                    <Link href={href}>
                      {acao}
                      <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {a.ajustes_semana.length > 0 && (
            <div className="mt-4 space-y-2">
              <h3 className="text-sm font-medium">Ajustes de estoque nos últimos 7 dias</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Quando</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead className="text-right">Quantidade</TableHead>
                    <TableHead className="text-right">Valor ao custo</TableHead>
                    <TableHead>Quem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {a.ajustes_semana.map((j, i) => (
                    <TableRow key={i}>
                      <TableCell className="tabular-nums">{formatarDataHora(j.quando)}</TableCell>
                      <TableCell className="whitespace-normal">{j.produto}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {j.quantidade > 0 ? "+" : ""}
                        {j.quantidade}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatarMoeda(Number(j.valor))}</TableCell>
                      <TableCell className="whitespace-normal">{j.quem ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {semVendas ? (
        <EstadoVazio
          titulo="Nenhuma venda ainda"
          descricao="Os números aparecem aqui depois da primeira venda."
          acao={
            <Button asChild>
              <Link href="/pdv">
                <ShoppingCart aria-hidden />
                Ir para o PDV
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <Card className="shadow-card">
            <CardContent>
              <GraficoVendas dias={p.grafico} />
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="shadow-card">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="font-heading">Mais vendidos do mês</CardTitle>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/relatorios">
                    Ranking completo
                    <ArrowRight aria-hidden />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {p.top_produtos.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhuma venda neste mês.</p>
                ) : (
                  <ol className="divide-y">
                    {p.top_produtos.map((t, i) => (
                      <li key={t.variacao_id} className="flex items-baseline gap-3 py-2 text-sm">
                        <span className="w-4 text-muted-foreground tabular-nums">{i + 1}</span>
                        <span className="min-w-0 flex-1">{t.produto}</span>
                        <span className="text-muted-foreground tabular-nums">{t.quantidade} un.</span>
                        <span className="font-medium tabular-nums">{formatarMoeda(Number(t.valor))}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>

            <Card className="shadow-card">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="font-heading">Vendas do mês por vendedor</CardTitle>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/comissoes">
                    Comissões
                    <ArrowRight aria-hidden />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {p.vendedores.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhuma venda neste mês.</p>
                ) : (
                  <ul className="divide-y">
                    {p.vendedores.map((v) => (
                      <li key={v.vendedor_id ?? "sem"} className="flex items-baseline gap-3 py-2 text-sm">
                        <span className="min-w-0 flex-1">{v.nome}</span>
                        <span className="text-muted-foreground tabular-nums">{n(v.vendas, "venda", "vendas")}</span>
                        <span className="font-medium tabular-nums">{formatarMoeda(Number(v.total))}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {configurando && dono && (
        <p className="text-sm text-muted-foreground">
          A loja ainda está em configuração.{" "}
          <Link href="/onboarding" className="font-medium underline">
            Continuar configuração
          </Link>
        </p>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Início do caixa
// ---------------------------------------------------------------------------

const ESTADOS_PERDA = {
  pendente: { texto: "Aguardando", classe: "border-warning/40 bg-warning-bg text-warning" },
  aprovada: { texto: "Aprovada", classe: "border-success/40 bg-success-bg text-success" },
  recusada: { texto: "Recusada", classe: "border-destructive/40 bg-danger-bg text-destructive" },
} as const;

function InicioCaixa({ nome, dados }: { nome: string; dados: PainelCaixa }) {
  const { caixa, minhas_vendas: v, minhas_perdas: perdas } = dados;
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">{nome}</h1>
          <p className="text-sm text-muted-foreground">Bom trabalho hoje.</p>
        </div>
        <BotaoAtualizar />
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading">Caixa</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {caixa ? (
              <>
                <p className="text-sm">
                  Aberto desde {formatarDataHora(caixa.aberto_em)}.
                  {caixa.esquecido && <span className="block text-destructive">Ficou aberto de um dia anterior. Feche antes de vender.</span>}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild>
                    <Link href="/pdv">
                      <ShoppingCart aria-hidden />
                      Ir para o PDV
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/caixa">Ver caixa</Link>
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">O caixa está fechado.</p>
                <Button asChild>
                  <Link href="/caixa">
                    <Wallet aria-hidden />
                    Abrir caixa
                  </Link>
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading">Suas vendas hoje</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-heading text-2xl font-semibold tabular-nums">{formatarMoeda(Number(v.total))}</p>
            <p className="text-sm text-muted-foreground">
              {v.vendas === 0 ? "Nenhuma venda registrada por você hoje." : `${v.vendas} ${v.vendas === 1 ? "venda registrada" : "vendas registradas"} por você.`}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-card">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="font-heading">Perdas que você enviou</CardTitle>
          <Button asChild variant="ghost" size="sm">
            <Link href="/estoque/perdas/nova">Registrar perda</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {perdas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma perda pendente ou decidida nos últimos 7 dias.</p>
          ) : (
            <ul className="divide-y">
              {perdas.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    {x.quantidade} × {x.produto}
                    <span className="block text-xs text-muted-foreground">
                      {MOTIVOS_PERDA[x.motivo as keyof typeof MOTIVOS_PERDA] ?? x.motivo} · {formatarDataHora(x.registrada_em)}
                      {x.motivo_recusa && ` · ${x.motivo_recusa}`}
                    </span>
                  </span>
                  <Badge variant="outline" className={ESTADOS_PERDA[x.estado].classe}>
                    {ESTADOS_PERDA[x.estado].texto}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
