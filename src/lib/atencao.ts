import { cache } from "react";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { criarClienteServidor } from "@/lib/supabase/server";

// Central de atenção (docs/ux/modernizacao-ux-cx.md, Fase 2, item 9).
// Uma consulta por acesso: o menu (contadores) e o sino da barra superior usam o mesmo resultado.

type Soma = { quantidade: number; valor: number };
export type Atencao = {
  caixa_esquecido: string | null;
  fiados_vencidos: Soma;
  perdas_pendentes?: number;
  contas_vencidas?: Soma;
  abaixo_minimo?: number;
};

export type ItemAtencao = {
  chave: "caixa" | "contas" | "fiados" | "perdas" | "minimo";
  texto: string;
  href: string;
  acao: string;
  grave?: boolean;
};

export const carregarAtencao = cache(async (): Promise<Atencao | null> => {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("central_atencao");
  if (error || !data) return null;
  return data as unknown as Atencao;
});

const n = (x: number, um: string, varios: string) => `${x} ${x === 1 ? um : varios}`;

// Itens em ordem de urgência: o que trava o dia primeiro.
export function itensAtencao(a: Atencao): ItemAtencao[] {
  const itens: ItemAtencao[] = [];
  if (a.caixa_esquecido)
    itens.push({ chave: "caixa", texto: `Caixa aberto desde ${formatarDataHora(a.caixa_esquecido)}, sem fechamento.`, href: "/caixa", acao: "Fechar caixa", grave: true });
  if (a.contas_vencidas?.quantidade)
    itens.push({
      chave: "contas",
      texto: `${n(a.contas_vencidas.quantidade, "conta vencida", "contas vencidas")}: ${formatarMoeda(Number(a.contas_vencidas.valor))}.`,
      href: "/despesas",
      acao: "Pagar",
      grave: true,
    });
  if (a.fiados_vencidos.quantidade)
    itens.push({
      chave: "fiados",
      texto: `${n(a.fiados_vencidos.quantidade, "fiado vencido", "fiados vencidos")}: ${formatarMoeda(Number(a.fiados_vencidos.valor))} em aberto.`,
      href: "/fiado?situacao=vencidos",
      acao: "Ver clientes",
    });
  if (a.perdas_pendentes)
    itens.push({ chave: "perdas", texto: `${n(a.perdas_pendentes, "perda aguardando", "perdas aguardando")} aprovação.`, href: "/estoque/perdas", acao: "Decidir" });
  if (a.abaixo_minimo)
    itens.push({ chave: "minimo", texto: `${n(a.abaixo_minimo, "produto abaixo", "produtos abaixo")} do mínimo.`, href: "/relatorios?aba=recompra", acao: "Ver recompra" });
  return itens;
}
