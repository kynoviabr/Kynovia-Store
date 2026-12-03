import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio, SemPermissao } from "@/components/estados";
import { MensagemFormulario } from "@/components/formulario";
import { numeroParaCampo } from "@/lib/catalogo";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormularioKit } from "../formulario-kit";

export default function PaginaKit(props: PageProps<"/produtos/kits/[id]">) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/produtos" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Produtos
      </Link>
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo {...props} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ params, searchParams }: PageProps<"/produtos/kits/[id]">) {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return <SemPermissao descricao="Só dono e gerente editam kits." link={{ href: "/produtos", texto: "Ver produtos" }} />;
  const [{ id }, { salvo }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <EstadoVazio titulo="Kit não encontrado" />;
  const supabase = await criarClienteServidor();
  const { data: p, error } = await supabase
    .from("produtos")
    .select("id, nome, tipo, ativo, variacoes(id, ean, codigo, preco_venda, ativo)")
    .eq("id", id)
    .maybeSingle();
  if (error) return <EstadoErro titulo="Não foi possível carregar o kit." />;
  if (!p || p.tipo !== "kit" || !p.variacoes[0]) return <EstadoVazio titulo="Kit não encontrado" />;
  const v = p.variacoes[0];
  const { data: componentes } = await supabase
    .from("kits_componentes")
    .select("variacao_id, quantidade, variacoes!kits_componentes_variacao_id_fkey(nome, ean, codigo, preco_venda, variacoes_custo(custo), produtos(nome, marcas(nome)))")
    .eq("kit_variacao_id", v.id);

  return (
    <>
      <header>
        <h1 className="text-2xl">{p.nome}</h1>
        <p className="text-sm text-muted-foreground">Kit · código {v.codigo}</p>
      </header>
      {salvo && <MensagemFormulario estado={{ sucesso: "Kit salvo." }} />}
      <FormularioKit
        key={JSON.stringify({ p, componentes })}
        podeVerCusto
        kit={{
          id: p.id,
          novo: false,
          nome: p.nome,
          preco_venda: numeroParaCampo(v.preco_venda),
          ean: v.ean ?? "",
          codigo: v.codigo,
          ativo: p.ativo,
          componentes: (componentes ?? []).map((c) => ({
            variacao_id: c.variacao_id,
            descricao: [c.variacoes?.produtos?.marcas?.nome, c.variacoes?.produtos?.nome, c.variacoes?.nome].filter(Boolean).join(" · "),
            codigo: c.variacoes?.ean ?? c.variacoes?.codigo ?? "",
            quantidade: c.quantidade,
            custo: c.variacoes?.variacoes_custo?.custo ?? null,
            preco: c.variacoes?.preco_venda ?? null,
          })),
        }}
      />
    </>
  );
}
