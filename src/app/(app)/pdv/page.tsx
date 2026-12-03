import { Suspense } from "react";
import Link from "next/link";
import { Settings, Wallet } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatarDataHora } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { AberturaCaixa } from "../caixa/componentes";
import { carregarFormas, carregarVendedores, carregarLojaRecibo, carregarResumoCaixa } from "./dados";
import { Pdv } from "./pdv";

export default function PaginaPdv() {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  const supabase = await criarClienteServidor();
  const [{ resumo, erro }, formas, membros, { loja, limite }, { count: produtos }] = await Promise.all([
    carregarResumoCaixa(),
    carregarFormas(),
    carregarVendedores(),
    carregarLojaRecibo(),
    supabase.from("variacoes").select("id", { count: "exact", head: true }).eq("ativo", true),
  ]);
  if (erro) return <EstadoErro titulo="Não foi possível carregar o caixa." />;

  const cabecalho = (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl">PDV</h1>
        {resumo && (
          <p className="text-sm text-muted-foreground">
            Caixa aberto em {formatarDataHora(resumo.aberto_em)} · {resumo.vendas} {resumo.vendas === 1 ? "venda" : "vendas"}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <Button asChild variant="outline">
          <Link href="/caixa">
            <Wallet aria-hidden />
            Caixa
          </Link>
        </Button>
        {sessao.papel !== "caixa" && (
          <Button asChild variant="ghost">
            <Link href="/pdv/configuracao">
              <Settings aria-hidden />
              Configuração
            </Link>
          </Button>
        )}
      </div>
    </header>
  );

  if (!produtos) {
    return (
      <>
        {cabecalho}
        <EstadoVazio
          titulo="Cadastre produtos antes de vender"
          descricao="O PDV usa o catálogo da loja."
          acao={
            <Button asChild>
              <Link href="/produtos">Ir para produtos</Link>
            </Button>
          }
        />
      </>
    );
  }

  if (!resumo) {
    return (
      <>
        {cabecalho}
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Abra o caixa para vender</CardTitle>
            <CardDescription>Informe o dinheiro que está na gaveta para o troco.</CardDescription>
          </CardHeader>
          <CardContent>
            <AberturaCaixa />
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      {cabecalho}
      <Pdv usuarioId={sessao.usuarioId} papel={sessao.papel} limiteDesconto={limite} formas={formas} membros={membros} loja={loja} />
    </>
  );
}
