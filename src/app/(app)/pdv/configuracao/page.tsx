import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { EstadoCarregando, SemPermissao } from "@/components/estados";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormasPagamento } from "./formas";
import { FormularioConfiguracao, FormularioPin } from "./formularios";

export default function PaginaConfiguracaoPdv() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/pdv" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        PDV
      </Link>
      <header>
        <h1 className="text-2xl">Configuração do PDV</h1>
        <p className="text-sm text-muted-foreground">Formas de pagamento, limite de desconto, taxas da maquininha e PIN de liberação.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return <SemPermissao descricao="A configuração do PDV é de dono e gerente." link={{ href: "/pdv", texto: "Voltar ao PDV" }} />;
  const supabase = await criarClienteServidor();
  const [{ data: loja }, { data: formas }, { data: temPin }] = await Promise.all([
    supabase.from("lojas").select("limite_desconto, prazo_troca").maybeSingle(),
    supabase.from("formas_pagamento").select("id, nome, tipo, taxa, ativa").order("criada_em"),
    supabase.rpc("tenho_pin"),
  ]);
  return (
    <>
      {sessao.papel === "dono" && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Formas de pagamento</CardTitle>
            <CardDescription>O que o caixa pode receber no PDV. Desligar uma forma não muda as vendas já feitas.</CardDescription>
          </CardHeader>
          <CardContent>
            <FormasPagamento formas={(formas ?? []).map((f) => ({ id: f.id, nome: f.nome, tipo: f.tipo, ativa: f.ativa }))} />
          </CardContent>
        </Card>
      )}
      {sessao.papel === "dono" && (
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="font-heading text-base">Desconto e taxas</CardTitle>
          </CardHeader>
          <CardContent>
            <FormularioConfiguracao
              limite={Number(loja?.limite_desconto ?? 10)}
              prazo={loja?.prazo_troca ?? 30}
              formas={(formas ?? []).filter((f) => f.ativa).map((f) => ({ ...f, taxa: Number(f.taxa) }))}
            />
          </CardContent>
        </Card>
      )}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">Meu PIN de liberação</CardTitle>
          <CardDescription>
            Você digita o PIN no PDV para liberar um desconto acima do limite, ou fiado para cliente com conta vencida, sem trocar de login.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {temPin && (
            <p className="flex items-center gap-2 text-sm text-success">
              <CheckCircle2 className="size-4" aria-hidden />
              Você já tem um PIN.
            </p>
          )}
          <FormularioPin temPin={Boolean(temPin)} />
        </CardContent>
      </Card>
    </>
  );
}
