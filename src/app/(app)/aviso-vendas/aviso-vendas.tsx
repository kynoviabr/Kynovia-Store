"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleDollarSign, RotateCw } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { formatarData, formatarDataHora, formatarHora, formatarMoeda } from "@/lib/formatos";
import { abrirVendas, contarVendasNovas, type VendasRecentes } from "./actions";

const INTERVALO = 60_000;
// Venda de hoje mostra só o horário; de outro dia, data e horário.
const quando = (d: string) => (formatarData(d) === formatarData(new Date()) ? formatarHora(d) : formatarDataHora(d));
const n = (x: number, um: string, varios: string) => `${x} ${x === 1 ? um : varios}`;

// Cifrão da barra superior (docs/modulos/m8-aviso-vendas.md): vendas novas desde a última olhada.
// Atualiza a cada minuto com a aba visível, ao trocar de tela e ao voltar para a aba.
export function AvisoVendas({ inicial, gestao }: { inicial: number | null; gestao: boolean }) {
  const caminho = usePathname();
  const [novas, setNovas] = useState(inicial ?? 0);
  const [pulso, setPulso] = useState(0);
  const [aberto, setAberto] = useState(false);
  // undefined: carregando; null: erro.
  const [lista, setLista] = useState<VendasRecentes | null | undefined>(undefined);
  const ultimo = useRef(inicial ?? 0);
  const abertoRef = useRef(false);

  // Pergunta ao servidor; com o menu aberto não mexe no número (a pessoa está vendo a lista).
  const conferir = useRef(async () => {
    if (document.visibilityState !== "visible" || abertoRef.current) return;
    const r = await contarVendasNovas().catch(() => null);
    if (r === null || abertoRef.current) return;
    if (r > ultimo.current) setPulso((p) => p + 1);
    ultimo.current = r;
    setNovas(r);
  });

  useEffect(() => {
    const id = setInterval(() => conferir.current(), INTERVALO);
    const aoVoltar = () => conferir.current();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, []);

  // Ao trocar de tela (o layout não recarrega sozinho).
  const primeiraTela = useRef(true);
  useEffect(() => {
    if (primeiraTela.current) {
      primeiraTela.current = false;
      return;
    }
    conferir.current();
  }, [caminho]);

  async function carregar() {
    setLista(undefined);
    const r = await abrirVendas().catch(() => null);
    setLista(r);
    if (r) {
      ultimo.current = 0;
      setNovas(0);
    }
  }

  function alternar(a: boolean) {
    setAberto(a);
    abertoRef.current = a;
    if (a) carregar();
  }

  const rotulo = novas ? `Vendas: ${n(novas, "nova", "novas")} desde a última vez` : "Vendas: nenhuma nova";

  return (
    <DropdownMenu open={aberto} onOpenChange={alternar}>
      <DropdownMenuTrigger
        className={[
          "relative flex size-9 items-center justify-center rounded-full transition-colors outline-none hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/40 data-[state=open]:bg-subtle",
          novas ? "text-success" : "text-foreground/75 hover:text-foreground",
        ].join(" ")}
        aria-label={rotulo}
      >
        <CircleDollarSign className="size-[18px]" strokeWidth={1.75} aria-hidden />
        {novas > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-success px-1 text-[10px] leading-none font-semibold text-white tabular-nums ring-2 ring-white" aria-hidden>
            {pulso > 0 && <span key={pulso} className="absolute inset-0 rounded-full bg-success [animation-iteration-count:1] motion-safe:animate-ping" />}
            <span className="relative">{novas > 99 ? "99+" : novas}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[22rem] max-w-[calc(100vw-2rem)] p-1.5">
        <DropdownMenuLabel className="flex items-baseline justify-between gap-2 px-2 pt-1 pb-1.5">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{gestao ? "Vendas de hoje" : "Vendas dos colegas hoje"}</span>
          {lista && (
            <span className="text-sm font-semibold text-foreground tabular-nums">
              {gestao && lista.hoje.total !== undefined ? `${formatarMoeda(Number(lista.hoje.total))} · ` : ""}
              {n(lista.hoje.quantidade, "venda", "vendas")}
            </span>
          )}
        </DropdownMenuLabel>

        {lista === undefined ? (
          <div className="space-y-2 px-2 py-2" role="status" aria-label="Carregando vendas">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-4/5" />
          </div>
        ) : lista === null ? (
          <div className="px-2 py-2">
            <p className="text-sm text-muted-foreground">Não foi possível carregar as vendas.</p>
            <DropdownMenuItem
              className="mt-1 -ml-2 w-fit gap-1.5 text-sm font-medium text-primary"
              onSelect={(e) => {
                e.preventDefault();
                carregar();
              }}
            >
              <RotateCw className="size-3.5" aria-hidden />
              Tentar de novo
            </DropdownMenuItem>
          </div>
        ) : lista.vendas.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">Nenhuma venda hoje ainda.</p>
        ) : (
          lista.vendas.map((v) => (
            <DropdownMenuItem key={v.id} asChild className="gap-2.5 rounded-lg px-2 py-2">
              <Link href={`/vendas/${v.id}`}>
                <span className={`size-2 shrink-0 rounded-full ${v.nova ? "bg-success" : "bg-transparent"}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm leading-5 font-medium">
                    Venda nº {v.numero}
                    {v.nova && <span className="sr-only"> (nova)</span>}
                  </span>
                  <span className="block truncate text-xs leading-4 text-muted-foreground">
                    {[v.vendedor, quando(v.criada_em)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {v.valor !== undefined && <span className="shrink-0 text-sm font-medium tabular-nums">{formatarMoeda(Number(v.valor))}</span>}
              </Link>
            </DropdownMenuItem>
          ))
        )}

        <DropdownMenuSeparator className="mx-2" />
        <DropdownMenuItem asChild className="rounded-lg px-2 py-2 text-sm font-medium text-primary">
          <Link href="/vendas">Ver todas as vendas →</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
