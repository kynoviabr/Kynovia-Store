import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CartaoCentral } from "@/components/cartao-central";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { exigirLoja } from "@/lib/sessao";
import type { Tables } from "@/lib/supabase/database.types";
import { criarClienteServidor } from "@/lib/supabase/server";
import { sair } from "@/app/(auth)/actions";
import { ETAPAS, Progresso } from "./progresso";
import {
  EtapaAtivacao,
  EtapaCatalogo,
  EtapaConta,
  EtapaDados,
  EtapaDespesas,
  EtapaEmail,
  EtapaEquipe,
  EtapaFiscal,
} from "./etapas";

// Assistente de configuração da loja: oito etapas num cartão centralizado.
export default function PaginaOnboarding({ searchParams }: PageProps<"/onboarding">) {
  return (
    <Suspense
      fallback={
        <CartaoCentral titulo="Configurar sua loja" largura="max-w-2xl">
          <EstadoCarregando />
        </CartaoCentral>
      }
    >
      <Assistente searchParams={searchParams} />
    </Suspense>
  );
}

async function Assistente({ searchParams }: { searchParams: PageProps<"/onboarding">["searchParams"] }) {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") {
    return (
      <CartaoCentral titulo="Configurar sua loja">
        <SemPermissao descricao="Só o dono configura a loja." link={{ href: "/inicio", texto: "Ir para o início" }} />
      </CartaoCentral>
    );
  }

  const supabase = await criarClienteServidor();
  const { data: loja, error } = await supabase
    .from("lojas")
    .select("*")
    .maybeSingle();
  if (error || !loja) {
    return (
      <CartaoCentral titulo="Configurar sua loja">
        <EstadoErro titulo="Não foi possível carregar sua loja." />
      </CartaoCentral>
    );
  }
  if (loja.estado !== "configurando") redirect("/inicio");

  const params = await searchParams;
  const pedida = Number(params.etapa);
  const limite = Math.min(loja.etapa_concluida + 1, ETAPAS.length);
  const etapa = Number.isInteger(pedida) && pedida >= 1 && pedida <= limite ? pedida : limite;

  return (
    <CartaoCentral
      titulo={ETAPAS[etapa - 1]}
      largura="max-w-2xl"
      topo={<Progresso atual={etapa} concluida={loja.etapa_concluida} />}
      rodape={
        <form action={sair} className="text-center">
          <button type="submit" className="text-sm text-muted-foreground hover:text-foreground">
            Sair e continuar depois
          </button>
        </form>
      }
    >
      <Etapa numero={etapa} loja={loja} email={sessao.email} />
    </CartaoCentral>
  );
}

type Loja = Tables<"lojas">;

async function Etapa({ numero, loja, email }: { numero: number; loja: Loja; email: string }) {
  const supabase = await criarClienteServidor();

  switch (numero) {
    case 1:
      return <EtapaConta email={email} />;
    case 2:
      return <EtapaDados loja={loja} />;
    case 3:
      return <EtapaFiscal tipoDocumento={loja.tipo_documento} />;
    case 4: {
      const { data, error } = await supabase
        .from("convites_loja")
        .select("id, email, papel, estado, expira_em, novo_pedido_em")
        .in("estado", ["pendente", "expirado"])
        .order("criado_em", { ascending: false });
      if (error) return <EstadoErro titulo="Não foi possível carregar os convites." />;
      return (
        <EtapaEquipe
          convites={(data ?? []).map((c) => ({
            id: c.id!,
            email: c.email!,
            papel: c.papel!,
            estado: c.estado!,
            expira_em: c.expira_em!,
            novo_pedido_em: c.novo_pedido_em,
          }))}
        />
      );
    }
    case 5:
      return <EtapaEmail remetente={loja.remetente_nome ?? loja.nome} resposta={loja.email_resposta ?? email} />;
    case 6: {
      const [{ count, error }, { count: movimentos }] = await Promise.all([
        supabase.from("produtos").select("id", { count: "exact", head: true }).eq("ativo", true),
        supabase.from("movimentos").select("id", { count: "exact", head: true }),
      ]);
      if (error) return <EstadoErro titulo="Não foi possível contar os produtos." />;
      return <EtapaCatalogo produtos={count ?? 0} estoqueContado={Boolean(movimentos)} />;
    }
    case 7: {
      const { data, error } = await supabase.from("categorias_despesa").select("id, nome, ativa").order("nome");
      if (error) return <EstadoErro titulo="Não foi possível carregar as categorias." />;
      return <EtapaDespesas categorias={data ?? []} />;
    }
    default: {
      const { data, error } = await supabase.rpc("checklist_ativacao");
      if (error) return <EstadoErro titulo="Não foi possível conferir o checklist." />;
      return <EtapaAtivacao checklist={data as Checklist} />;
    }
  }
}

export type Checklist = {
  caixa: boolean;
  forma_pagamento: boolean;
  produto: boolean;
  // Aviso, não bloqueia a ativação.
  estoque_contado: boolean;
  completo: boolean;
};
