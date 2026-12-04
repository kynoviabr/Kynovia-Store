import Link from "next/link";
import { Suspense } from "react";
import {
  Boxes,
  ChevronRight,
  CreditCard,
  KeyRound,
  Mail,
  Percent,
  Store,
  Tags,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { EstadoCarregando, SemPermissao } from "@/components/estados";
import { exigirLoja } from "@/lib/sessao";

type Item = { href: string; titulo: string; descricao: string; icone: LucideIcon; papeis: string[] };
type Secao = { titulo: string; itens: Item[] };

const DONO = ["dono"];
const GESTAO = ["dono", "gerente"];

// Tudo o que se configura uma vez e muda pouco. O que é do dia a dia fica nos próprios módulos.
const SECOES: Secao[] = [
  {
    titulo: "Loja",
    itens: [
      { href: "/configuracoes/loja", titulo: "Dados da loja", descricao: "Nome, documento, telefone, endereço e logo.", icone: Store, papeis: DONO },
      { href: "/configuracoes/email", titulo: "E-mail", descricao: "Nome do remetente e e-mail de resposta dos recibos.", icone: Mail, papeis: DONO },
    ],
  },
  {
    titulo: "Vendas e PDV",
    itens: [
      {
        href: "/configuracoes/vendas",
        titulo: "Vendas e PDV",
        descricao: "Formas de pagamento, desconto máximo, prazo de troca e taxas da maquininha.",
        icone: CreditCard,
        papeis: DONO,
      },
    ],
  },
  {
    titulo: "Pessoas",
    itens: [
      { href: "/configuracoes/equipe", titulo: "Equipe", descricao: "Convites, papéis e acessos.", icone: Users, papeis: DONO },
      { href: "/configuracoes/vendedores", titulo: "Vendedores e comissão", descricao: "Quem vende e o percentual de cada um.", icone: Percent, papeis: DONO },
    ],
  },
  {
    titulo: "Estoque e catálogo",
    itens: [
      { href: "/configuracoes/locais", titulo: "Locais de estoque", descricao: "Loja, depósito e qual local vende.", icone: Boxes, papeis: DONO },
      { href: "/configuracoes/marcas", titulo: "Marcas", descricao: "Corrigir a escrita das marcas.", icone: Tags, papeis: GESTAO },
    ],
  },
  {
    titulo: "Financeiro",
    itens: [
      { href: "/configuracoes/categorias", titulo: "Categorias de despesa", descricao: "As categorias e onde aparecem no DRE.", icone: Wallet, papeis: GESTAO },
    ],
  },
  {
    titulo: "Minha conta",
    itens: [
      { href: "/configuracoes/minha-conta", titulo: "PIN de liberação", descricao: "Seu PIN para liberar desconto, fiado e troca no PDV.", icone: KeyRound, papeis: GESTAO },
    ],
  },
];

export default function PaginaConfiguracoes() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl">Configurações</h1>
        <p className="text-sm text-muted-foreground">O que se ajusta uma vez e muda pouco: a loja, as vendas, as pessoas e o catálogo.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa")
    return <SemPermissao descricao="As configurações são de dono e gerente." link={{ href: "/inicio", texto: "Voltar para o início" }} />;
  const secoes = SECOES.map((s) => ({ ...s, itens: s.itens.filter((i) => i.papeis.includes(sessao.papel)) })).filter((s) => s.itens.length);
  return (
    <div className="space-y-6">
      {sessao.papel !== "dono" && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <UserRound className="size-4" aria-hidden />
          Como gerente, você vê o que pode ajustar. O resto é do dono.
        </p>
      )}
      {secoes.map((s) => (
        <section key={s.titulo} className="space-y-2">
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{s.titulo}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {s.itens.map(({ href, titulo, descricao, icone: Icone }) => (
              <li key={href}>
                <Link href={href} className="group flex h-full items-start gap-3 rounded-lg border bg-card p-4 hover:border-primary/40">
                  <Icone className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium group-hover:underline">{titulo}</span>
                    <span className="block text-sm text-muted-foreground">{descricao}</span>
                  </span>
                  <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
