import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, Bell, ChevronRight } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { carregarAtencao, itensAtencao } from "@/lib/atencao";
import { formatarDataHora } from "@/lib/formatos";
import { destinoAviso } from "@/lib/gestor";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Cartao, Secao } from "../componentes";

export const metadata = { title: "Avisos" };

// Avisos (M13): o que pede atenção na loja (o mesmo do sino) e as notificações dos últimos 30 dias.
export default function PaginaAvisos() {
  return (
    <div className="space-y-5">
      <h1 className="text-xl">Avisos</h1>
      <Suspense fallback={<EstadoCarregando linhas={2} />}>
        <Atencao />
      </Suspense>
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Historico />
      </Suspense>
    </div>
  );
}

async function Atencao() {
  const a = await carregarAtencao();
  if (!a) return <EstadoErro titulo="Não foi possível carregar o que pede atenção." />;
  const itens = itensAtencao(a);
  return (
    <Secao titulo="Pede atenção">
      {itens.length ? (
        <Cartao className="p-0">
          <ul className="divide-y">
            {itens.map((i) => (
              <li key={i.chave} className="flex items-start gap-3 px-4 py-3 text-sm">
                <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${i.grave ? "text-destructive" : "text-warning"}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p>{i.texto}</p>
                  {/* A ação acontece no sistema completo: o app é só leitura. */}
                  <Link href={i.href} className="text-xs font-medium text-primary underline-offset-4 hover:underline">
                    {i.acao} no sistema
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </Cartao>
      ) : (
        <EstadoVazio titulo="Tudo em dia." descricao="Nada pede atenção agora." />
      )}
    </Secao>
  );
}

async function Historico() {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("gestor_avisos")
    .select("id, tipo, ref, texto, criado_em")
    .order("criado_em", { ascending: false })
    .limit(100);
  if (error) return <EstadoErro titulo="Não foi possível carregar os avisos recebidos." />;
  return (
    <Secao titulo="Recebidos nos últimos 30 dias">
      {data.length ? (
        <Cartao className="p-0">
          <ul className="divide-y">
            {data.map((a) => (
              <li key={a.id}>
                <Link href={destinoAviso(a.tipo, a.ref)} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-subtle">
                  <Bell className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p>{a.texto}</p>
                    <p className="text-xs text-muted-foreground">{formatarDataHora(a.criado_em)}</p>
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Cartao>
      ) : (
        <EstadoVazio titulo="Nenhum aviso recebido ainda." descricao="Ligue os avisos em Resumo › Preferências de aviso." />
      )}
    </Secao>
  );
}
