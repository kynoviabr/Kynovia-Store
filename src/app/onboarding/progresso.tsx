import Link from "next/link";
import { Check } from "lucide-react";

export const ETAPAS = [
  "Conta do dono",
  "Dados da loja",
  "Fiscal",
  "Equipe",
  "E-mail de envio",
  "Catálogo",
  "Despesas",
  "Ativação",
];

// Indicador de progresso: concluída (ícone de check), atual (destaque) e futura.
// Dá para voltar a qualquer etapa já liberada.
export function Progresso({ atual, concluida }: { atual: number; concluida: number }) {
  return (
    <nav aria-label="Etapas da configuração">
      <p className="mb-3 text-sm text-muted-foreground">
        Etapa {atual} de {ETAPAS.length}
      </p>
      <ol className="grid grid-cols-8 gap-1.5">
        {ETAPAS.map((nome, i) => {
          const n = i + 1;
          const feita = n <= concluida;
          const liberada = n <= concluida + 1;
          const ehAtual = n === atual;
          const barra = ehAtual ? "bg-primary" : feita ? "bg-success" : "bg-border";
          const conteudo = (
            <>
              <span className={`block h-1.5 rounded-full ${barra}`} aria-hidden />
              {/* Em telas estreitas só a barra aparece; "Etapa X de 8" e o título dizem onde a pessoa está. */}
              <span className="mt-1.5 hidden items-center gap-1 text-[11px] leading-tight sm:flex">
                {feita && <Check className="size-3 shrink-0 text-success" aria-hidden />}
                <span className={ehAtual ? "font-medium text-foreground" : "text-muted-foreground"}>{nome}</span>
              </span>
              <span className="sr-only">{feita ? "(concluída)" : ehAtual ? "(atual)" : "(pendente)"}</span>
            </>
          );
          return (
            <li key={nome} aria-current={ehAtual ? "step" : undefined}>
              {liberada && !ehAtual ? (
                <Link href={`/onboarding?etapa=${n}`} className="block hover:opacity-80">
                  {conteudo}
                </Link>
              ) : (
                conteudo
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
