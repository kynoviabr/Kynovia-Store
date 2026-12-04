import { Suspense } from "react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormasPagamento } from "./formas";
import { FormularioConfiguracao } from "./formularios";

// Configurações › Vendas e PDV: formas de pagamento, desconto, prazo de troca e taxas. Só o dono.
export default function PaginaVendasPdv() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl">Vendas e PDV</h1>
        <p className="text-sm text-muted-foreground">Formas de pagamento, desconto máximo do caixa, prazo de troca e taxas da maquininha.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono")
    return <SemPermissao descricao="Só o dono configura as vendas e o PDV." link={{ href: "/configuracoes", texto: "Voltar para Configurações" }} />;
  const supabase = await criarClienteServidor();
  const [{ data: loja }, { data: formas, error }] = await Promise.all([
    supabase.from("lojas").select("limite_desconto, prazo_troca").maybeSingle(),
    supabase.from("formas_pagamento").select("id, nome, tipo, taxa, ativa").order("criada_em"),
  ]);
  if (error) return <EstadoErro titulo="Não foi possível carregar a configuração." />;
  return (
    <>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">Formas de pagamento</CardTitle>
          <CardDescription>O que o caixa pode receber no PDV. Desligar uma forma não muda as vendas já feitas.</CardDescription>
        </CardHeader>
        <CardContent>
          <FormasPagamento formas={(formas ?? []).map((f) => ({ id: f.id, nome: f.nome, tipo: f.tipo, ativa: f.ativa }))} />
        </CardContent>
      </Card>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">Desconto, troca e taxas</CardTitle>
        </CardHeader>
        <CardContent>
          <FormularioConfiguracao
            limite={Number(loja?.limite_desconto ?? 10)}
            prazo={loja?.prazo_troca ?? 30}
            formas={(formas ?? []).filter((f) => f.ativa).map((f) => ({ ...f, taxa: Number(f.taxa) }))}
          />
        </CardContent>
      </Card>
    </>
  );
}
