"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Package, Receipt, Search, UserRound } from "lucide-react";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { CONFIGURACOES, GRUPOS } from "../navegacao";
import { buscarTudo, type ResultadoBusca } from "./actions";

const VAZIO: ResultadoBusca = { produtos: [], clientes: [], vendas: [] };
const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
// A plataforma só existe no navegador; no servidor o atalho aparece como Ctrl K.
const semAssinatura = () => () => {};
const ehMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

// Busca global (⌘K / Ctrl+K): ir para qualquer tela e achar produto, cliente ou venda pelo número.
export function BuscaGlobal({ gestao }: { gestao: boolean }) {
  const router = useRouter();
  const [aberta, setAberta] = useState(false);
  const [termo, setTermo] = useState("");
  const [resultado, setResultado] = useState<ResultadoBusca>(VAZIO);
  const [buscando, iniciar] = useTransition();
  const pedido = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mac = useSyncExternalStore(semAssinatura, ehMac, () => false);

  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setAberta((a) => !a);
      }
    };
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, []);

  // Pausa curta enquanto digita; resposta antiga é descartada.
  function digitar(valor: string) {
    setTermo(valor);
    clearTimeout(espera.current);
    const t = valor.trim();
    const meu = ++pedido.current;
    if (t.length < 2 && !/^\d$/.test(t)) return setResultado(VAZIO);
    espera.current = setTimeout(() => {
      iniciar(async () => {
        const r = await buscarTudo(t).catch(() => VAZIO);
        if (meu === pedido.current) setResultado(r);
      });
    }, 250);
  }

  const telas = [...GRUPOS.flatMap((g) => g.itens), CONFIGURACOES].filter(
    (i) => gestao || !i.gestao,
  );
  const telasFiltradas = termo.trim()
    ? telas.filter((i) =>
        normalizar(i.rotulo).includes(normalizar(termo.trim())),
      )
    : telas;
  const nada =
    !buscando &&
    termo.trim().length >= 2 &&
    !telasFiltradas.length &&
    !resultado.produtos.length &&
    !resultado.clientes.length &&
    !resultado.vendas.length;

  function ir(href: string) {
    setAberta(false);
    digitar("");
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberta(true)}
        className="flex h-9 items-center gap-2 rounded-full text-sm text-muted-foreground transition-colors outline-none hover:bg-subtle hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 max-md:w-9 max-md:justify-center md:w-56 md:border md:bg-card md:px-3 md:shadow-card"
        aria-label="Buscar produto, cliente, venda ou tela"
      >
        <Search
          className="size-[18px] shrink-0 md:size-4"
          strokeWidth={1.75}
          aria-hidden
        />
        <span className="hidden flex-1 text-left md:inline">Buscar…</span>
        <kbd
          className="hidden rounded border bg-subtle px-1.5 font-sans text-[11px] text-muted-foreground md:inline"
          suppressHydrationWarning
        >
          {mac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>
      <CommandDialog
        open={aberta}
        onOpenChange={(a) => {
          setAberta(a);
          if (!a) digitar("");
        }}
        title="Buscar"
        description="Procure produto, cliente, número da venda ou uma tela."
        className="sm:max-w-xl"
      >
        {/* A filtragem é nossa: o servidor já devolve só o que combina. */}
        <Command
          shouldFilter={false}
          className="vidro-flutuante bg-transparent"
        >
          <CommandInput
            value={termo}
            onValueChange={digitar}
            placeholder="Produto, cliente, nº da venda ou tela"
            aria-label="Buscar"
          />
          <CommandList className="max-h-[min(24rem,60vh)]">
            {buscando && (
              <p
                className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground"
                role="status"
              >
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                Buscando…
              </p>
            )}
            {nada && (
              <CommandEmpty>
                Nada encontrado para “{termo.trim()}”.
              </CommandEmpty>
            )}
            {resultado.vendas.length > 0 && (
              <CommandGroup heading="Vendas">
                {resultado.vendas.map((v) => (
                  <CommandItem
                    className="[&>svg:last-child]:hidden"
                    key={v.id}
                    value={`venda-${v.id}`}
                    onSelect={() => ir(v.href)}
                  >
                    <Receipt aria-hidden />
                    <span className="font-medium">Venda nº {v.numero}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {v.detalhe}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {resultado.produtos.length > 0 && (
              <CommandGroup heading="Produtos">
                {resultado.produtos.map((p) => (
                  <CommandItem
                    className="[&>svg:last-child]:hidden"
                    key={p.id}
                    value={`produto-${p.id}`}
                    onSelect={() => ir(p.href)}
                  >
                    <Package aria-hidden />
                    <span className="truncate font-medium">{p.nome}</span>
                    <span className="ml-auto shrink-0 truncate text-xs text-muted-foreground max-sm:hidden">
                      {p.detalhe}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {resultado.clientes.length > 0 && (
              <CommandGroup heading="Clientes">
                {resultado.clientes.map((c) => (
                  <CommandItem
                    className="[&>svg:last-child]:hidden"
                    key={c.id}
                    value={`cliente-${c.id}`}
                    onSelect={() => ir(c.href)}
                  >
                    <UserRound aria-hidden />
                    <span className="truncate font-medium">{c.nome}</span>
                    <span className="ml-auto shrink-0 truncate text-xs text-muted-foreground max-sm:hidden">
                      {c.detalhe}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {telasFiltradas.length > 0 && (
              <CommandGroup heading="Ir para">
                {telasFiltradas.map(({ href, rotulo, icone: Icone }) => (
                  <CommandItem
                    className="[&>svg:last-child]:hidden"
                    key={href}
                    value={`tela-${href}`}
                    onSelect={() => ir(href)}
                  >
                    <Icone strokeWidth={1.75} aria-hidden />
                    {rotulo}
                    <CommandShortcut>Tela</CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
