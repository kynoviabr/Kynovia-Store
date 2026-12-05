"use client";

import Link from "next/link";
import { Fragment } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { GRUPOS, INFO, VENDAS, type Aba } from "./catalogo";

// Navegação dos relatórios: uma pílula por grupo no topo da tela. Ao clicar, abre logo abaixo
// um menu flutuante com os relatórios do grupo (ícone, nome e frase curta). A pílula do grupo
// aberto mostra também o relatório atual, para a pessoa saber onde está sem abrir nada.
export function SeletorRelatorios({ aba }: { aba: Aba }) {
  return (
    <nav aria-label="Relatórios" className="flex flex-wrap items-center gap-2 print:hidden">
      {GRUPOS.map((g) => {
        const ativo = g.abas.includes(aba);
        return (
          <DropdownMenu key={g.titulo}>
            <DropdownMenuTrigger
              className={[
                "group flex h-9 max-w-full items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                ativo
                  ? "border-transparent bg-primary text-primary-foreground shadow-[0_6px_16px_-8px_hsl(243_100%_68%/0.8),inset_0_1px_0_hsl(0_0%_100%/0.2)]"
                  : "bg-card text-foreground/80 shadow-card hover:bg-subtle hover:text-foreground data-[state=open]:bg-subtle data-[state=open]:text-foreground",
              ].join(" ")}
            >
              <span className={ativo ? "font-medium" : ""}>{g.titulo}</span>
              {ativo && (
                <>
                  <span className="opacity-60" aria-hidden>
                    ·
                  </span>
                  <span className="truncate">{INFO[aba].nome}</span>
                </>
              )}
              <ChevronDown
                className="size-4 shrink-0 opacity-70 transition-transform duration-200 group-data-[state=open]:rotate-180"
                strokeWidth={1.75}
                aria-hidden
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={8} className="w-80 max-w-[calc(100vw-2rem)] p-1.5">
              <DropdownMenuLabel className="px-2 pt-1 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Relatórios de {g.titulo.toLowerCase()}
              </DropdownMenuLabel>
              {g.abas.map((a, i) => {
                const { nome, descricao, icone: Icone, secao } = INFO[a];
                const atual = a === aba;
                const novaSecao = secao && secao !== INFO[g.abas[i - 1]]?.secao;
                return (
                  <Fragment key={a}>
                    {novaSecao && (
                      <>
                        {i > 0 && <DropdownMenuSeparator />}
                        <DropdownMenuLabel className="px-2 pt-1.5 pb-1 text-xs text-muted-foreground">{secao}</DropdownMenuLabel>
                      </>
                    )}
                    <DropdownMenuItem asChild className={`items-start gap-2.5 rounded-lg px-2 py-2 ${atual ? "bg-primary/8" : ""}`}>
                      <Link href={`/relatorios?aba=${a}`} aria-current={atual ? "page" : undefined}>
                        <span
                          className={[
                            "mt-px flex size-7 shrink-0 items-center justify-center rounded-lg",
                            atual ? "bg-primary text-primary-foreground" : "bg-subtle text-muted-foreground",
                          ].join(" ")}
                        >
                          <Icone className="size-[15px]" strokeWidth={1.75} aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block leading-5 ${atual ? "font-medium" : ""}`}>{nome}</span>
                          <span className="block text-xs leading-4 text-muted-foreground">{descricao}</span>
                        </span>
                        {atual && <Check className="mt-1 size-4 text-primary" aria-label="Relatório aberto" />}
                      </Link>
                    </DropdownMenuItem>
                  </Fragment>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      })}
    </nav>
  );
}

export function CabecalhoRelatorio({ aba }: { aba: Aba }) {
  const { nome, descricao, icone: Icone } = INFO[aba];
  const grupo = aba in VENDAS ? "Vendas" : "Estoque";
  return (
    <header className="flex items-center gap-3.5 print:hidden">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
        <Icone className="size-5" strokeWidth={1.75} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">Relatório de {grupo.toLowerCase()}</p>
        <h1 className="font-heading text-xl leading-tight font-semibold tracking-tight sm:text-2xl">{nome}</h1>
        <p className="text-sm text-muted-foreground">{descricao}</p>
      </div>
    </header>
  );
}
