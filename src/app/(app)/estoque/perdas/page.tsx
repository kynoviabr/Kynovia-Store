import { Suspense } from "react";
import Link from "next/link";
import { CheckCircle2, ImageIcon, PackageX } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MOTIVOS_PERDA } from "@/lib/estoque";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarLocais, carregarNomesEquipe, urlsDasFotosPerda } from "../dados";
import { DecisaoPerda } from "./decisao";

const ABAS = { pendente: "Pendentes", aprovada: "Aprovadas", recusada: "Recusadas" } as const;
type Aba = keyof typeof ABAS;

export default function PaginaPerdas({ searchParams }: PageProps<"/estoque/perdas">) {
  return (
    <Suspense fallback={<EstadoCarregando linhas={5} />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/estoque/perdas">["searchParams"] }) {
  const sessao = await exigirLoja();
  const gestao = sessao.papel !== "caixa";
  const busca = await searchParams;
  const valor = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const aba: Aba = valor(busca.aba) in ABAS ? (valor(busca.aba) as Aba) : "pendente";

  const supabase = await criarClienteServidor();
  const [{ data: perdas, error }, { locais }, nomes] = await Promise.all([
    supabase
      .from("perdas")
      .select(
        "id, quantidade, motivo, observacao, foto_path, estado, local_id, registrada_por, registrada_em, decidida_por, decidida_em, motivo_recusa, perdas_valores(valor_total), variacoes(nome, ean, codigo, produtos(nome, marcas(nome)), variacoes_custo(custo))",
      )
      .eq("estado", aba)
      .order(aba === "pendente" ? "registrada_em" : "decidida_em", { ascending: aba === "pendente" })
      .limit(100),
    carregarLocais(),
    carregarNomesEquipe(),
  ]);
  const fotos = await urlsDasFotosPerda((perdas ?? []).map((p) => p.foto_path));
  const nomeLocal = Object.fromEntries(locais.map((l) => [l.id, l.nome]));
  const total = (perdas ?? []).reduce((s, p) => s + Number(p.perdas_valores?.valor_total ?? 0), 0);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Perdas</h1>
          <p className="text-sm text-muted-foreground">
            {gestao ? "Aprove ou recuse. A perda aprovada baixa o estoque e entra no DRE pelo custo." : "As perdas que você registrou."}
          </p>
        </div>
        <Button asChild>
          <Link href="/estoque/perdas/nova">
            <PackageX aria-hidden />
            Registrar perda
          </Link>
        </Button>
      </header>
      {valor(busca.registrada) === "1" && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-success/20 bg-success-bg px-4 py-3 text-sm text-success">
          <CheckCircle2 className="size-4" aria-hidden />
          Perda registrada. Ela aguarda aprovação do dono ou do gerente.
        </p>
      )}
      <nav aria-label="Situação das perdas" className="inline-flex w-max items-center gap-0.5 rounded-lg bg-subtle p-0.5">
        {(Object.keys(ABAS) as Aba[]).map((a) => (
          <Link
            key={a}
            href={`/estoque/perdas?aba=${a}`}
            aria-current={a === aba ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-sm transition-colors ${a === aba ? "bg-card font-medium text-foreground shadow-card" : "text-muted-foreground hover:text-foreground"}`}
          >
            {ABAS[a]}
          </Link>
        ))}
      </nav>
      {error ? (
        <EstadoErro titulo="Não foi possível carregar as perdas." />
      ) : !perdas?.length ? (
        <EstadoVazio titulo={aba === "pendente" ? "Nenhuma perda pendente" : `Nenhuma perda ${ABAS[aba].toLowerCase().slice(0, -1)}`} />
      ) : (
        <Card className="shadow-card">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-right">Qtd.</TableHead>
                  <TableHead>Motivo</TableHead>
                  <TableHead>Registrada</TableHead>
                  {gestao && <TableHead className="text-right">{aba === "aprovada" ? "Valor" : "Valor estimado"}</TableHead>}
                  {aba !== "pendente" && <TableHead>Decisão</TableHead>}
                  {aba === "pendente" && gestao && (
                    <TableHead className="text-right">
                      <span className="sr-only">Ações</span>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {perdas.map((p) => {
                  const descricao = [p.variacoes?.produtos?.marcas?.nome, p.variacoes?.produtos?.nome, p.variacoes?.nome].filter(Boolean).join(" · ");
                  const custo = p.variacoes?.variacoes_custo?.custo;
                  const foto = p.foto_path ? fotos[p.foto_path] : null;
                  const propria = p.registrada_por === sessao.usuarioId && sessao.papel !== "dono";
                  return (
                    <TableRow key={p.id} className="align-top">
                      <TableCell className="whitespace-normal">
                        <p className="font-medium">{descricao}</p>
                        <p className="text-xs text-muted-foreground">
                          {[p.variacoes?.ean ?? p.variacoes?.codigo, nomeLocal[p.local_id]].filter(Boolean).join(" · ")}
                        </p>
                        {foto && (
                          <a href={foto} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs underline">
                            <ImageIcon className="size-3.5" aria-hidden />
                            Ver foto
                          </a>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{p.quantidade}</TableCell>
                      <TableCell className="min-w-40 whitespace-normal">
                        {MOTIVOS_PERDA[p.motivo as keyof typeof MOTIVOS_PERDA] ?? p.motivo}
                        {p.observacao && <p className="max-w-64 text-xs text-muted-foreground">{p.observacao}</p>}
                      </TableCell>
                      <TableCell className="text-sm">
                        {p.registrada_por ? (nomes[p.registrada_por] ?? "") : ""}
                        <p className="text-xs text-muted-foreground">{formatarDataHora(p.registrada_em)}</p>
                      </TableCell>
                      {gestao && (
                        <TableCell className="text-right tabular-nums">
                          {p.perdas_valores
                            ? formatarMoeda(Number(p.perdas_valores.valor_total))
                            : custo
                              ? formatarMoeda(Number(custo) * p.quantidade)
                              : <span className="text-warning">sem custo</span>}
                        </TableCell>
                      )}
                      {aba !== "pendente" && (
                        <TableCell className="whitespace-normal text-sm">
                          {p.decidida_por ? (nomes[p.decidida_por] ?? "") : ""}
                          <p className="text-xs text-muted-foreground">{formatarDataHora(p.decidida_em)}</p>
                          {p.motivo_recusa && <p className="max-w-64 text-xs">{p.motivo_recusa}</p>}
                        </TableCell>
                      )}
                      {aba === "pendente" && gestao && (
                        <TableCell className="w-56 whitespace-normal text-right">
                          {propria ? (
                            <p className="text-xs text-muted-foreground">Registrada por você. Outro gerente ou o dono decide.</p>
                          ) : (
                            <DecisaoPerda id={p.id} descricao={`${p.quantidade} × ${descricao}`} />
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {gestao && aba === "aprovada" && (
              <p className="mt-4 text-right text-sm font-medium">Total nesta lista: {formatarMoeda(total)}</p>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
