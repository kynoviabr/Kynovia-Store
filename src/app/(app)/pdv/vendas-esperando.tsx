"use client";

import { useState, useTransition } from "react";
import { Clock, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import type { VendaEsperando } from "@/lib/vitrine";
import { abrirCarrinho, descartarCarrinho, vendasEsperando, type CarrinhoPdv } from "../vitrine/actions";

// Vendas montadas na Vitrine e mandadas para o caixa (M4). Abrir põe os itens na venda do PDV.
export function VendasEsperando({
  inicial,
  vendaComItens,
  aoAbrir,
}: {
  inicial: VendaEsperando[];
  vendaComItens: boolean;
  aoAbrir: (c: CarrinhoPdv, modo: "juntar" | "trocar") => void;
}) {
  const [lista, setLista] = useState(inicial);
  const [aberto, setAberto] = useState(false);
  const [escolhida, setEscolhida] = useState<CarrinhoPdv | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  function atualizar() {
    iniciar(async () => setLista(await vendasEsperando().catch(() => lista)));
  }

  function abrir(id: string) {
    setErro(null);
    iniciar(async () => {
      const r = await abrirCarrinho(id).catch(() => ({ erro: "Sem conexão. Tente de novo.", carrinho: undefined }));
      if (r.erro || !r.carrinho) {
        setErro(r.erro ?? "Esta venda não está mais disponível.");
        setLista(await vendasEsperando().catch(() => lista));
        return;
      }
      setLista((l) => l.filter((v) => v.id !== id));
      if (vendaComItens) return setEscolhida(r.carrinho);
      aoAbrir(r.carrinho, "trocar");
      setAberto(false);
    });
  }

  function descartar(id: string) {
    if (!window.confirm("Descartar esta venda esperando? Os itens saem da lista.")) return;
    setErro(null);
    iniciar(async () => {
      const r = await descartarCarrinho(id).catch(() => ({ erro: "Sem conexão. Tente de novo." }));
      if (r.erro) setErro(r.erro);
      setLista(await vendasEsperando().catch(() => lista));
    });
  }

  return (
    <>
      <Button
        type="button"
        variant={lista.length ? "secondary" : "outline"}
        onClick={() => {
          setAberto(true);
          atualizar();
        }}
      >
        <Clock aria-hidden />
        {lista.length ? `${lista.length} ${lista.length === 1 ? "venda esperando" : "vendas esperando"}` : "Vendas esperando"}
      </Button>
      <Dialog
        open={aberto}
        onOpenChange={(a) => {
          setAberto(a);
          if (!a) setEscolhida(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading">Vendas esperando</DialogTitle>
            <DialogDescription>Montadas na Vitrine e mandadas para o caixa. Quem montou fica como vendedor.</DialogDescription>
          </DialogHeader>
          {escolhida ? (
            <div className="space-y-3">
              <p className="text-sm">A venda atual já tem itens. O que fazer com os itens da venda esperando?</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    aoAbrir(escolhida, "juntar");
                    setEscolhida(null);
                    setAberto(false);
                  }}
                >
                  Juntar com a venda atual
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    aoAbrir(escolhida, "trocar");
                    setEscolhida(null);
                    setAberto(false);
                  }}
                >
                  Trocar pela venda esperando
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {erro && (
                <p role="alert" className="text-sm text-destructive">
                  {erro}
                </p>
              )}
              {ocupado && !lista.length ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Carregando…
                </p>
              ) : !lista.length ? (
                <p className="text-sm text-muted-foreground">Nenhuma venda esperando.</p>
              ) : (
                <ul className="divide-y">
                  {lista.map((v) => (
                    <li key={v.id} className="flex items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{v.referencia || `Venda de ${v.montado_por ?? "alguém da equipe"}`}</p>
                        <p className="text-xs text-muted-foreground">
                          {v.montado_por} · {formatarDataHora(v.enviado_em)} · {v.resumo.unidades} {v.resumo.unidades === 1 ? "item" : "itens"} ·{" "}
                          {formatarMoeda(v.resumo.total)}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button size="sm" disabled={ocupado} onClick={() => abrir(v.id)}>
                          Abrir
                        </Button>
                        <Button size="icon-sm" variant="ghost" disabled={ocupado} onClick={() => descartar(v.id)} title="Descartar">
                          <Trash2 aria-hidden />
                          <span className="sr-only">Descartar</span>
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
