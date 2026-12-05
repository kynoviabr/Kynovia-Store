"use client";

import Link from "next/link";
import { KeyRound, LogOut, Settings } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { sair } from "@/app/(auth)/actions";

// Menu da conta na barra superior: loja, e-mail, papel, Minha conta e Sair.
export function MenuConta({ email, papel, loja, gestao }: { email: string; papel: string; loja: string; gestao: boolean }) {
  const iniciais = (email.split("@")[0] ?? "?").replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase() || "?";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2.5 rounded-full py-1 pr-1 pl-3 text-left transition-colors outline-none hover:bg-subtle focus-visible:ring-3 focus-visible:ring-ring/40">
        <span className="hidden min-w-0 sm:block">
          <span className="block max-w-48 truncate text-[13px] font-medium leading-tight">{loja}</span>
          <span className="block text-[11px] leading-tight text-texto-suave">{papel}</span>
        </span>
        <Avatar className="size-8 ring-2 ring-white">
          <AvatarFallback className="bg-primary-light text-xs font-semibold text-primary-dark">{iniciais}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm font-medium text-foreground">{email}</span>
          <span className="block text-xs text-texto-suave">
            {papel} · {loja}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {gestao && (
          <>
            <DropdownMenuItem asChild>
              <Link href="/configuracoes/minha-conta">
                <KeyRound aria-hidden />
                Minha conta
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/configuracoes">
                <Settings aria-hidden />
                Configurações
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <form action={sair}>
          <DropdownMenuItem asChild>
            <button type="submit" className="w-full">
              <LogOut aria-hidden />
              Sair
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
