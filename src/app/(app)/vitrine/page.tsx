import { Suspense } from "react";
import { EstadoCarregando, EstadoErro } from "@/components/estados";
import { CONCENTRACOES, GENEROS, TIPOS } from "@/lib/catalogo";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { normalizarCarrinho, ORDENS, VOLUMES, type FiltrosVitrine } from "@/lib/vitrine";
import { carregarResumoCaixa } from "../pdv/dados";
import { carregarMarcas } from "../produtos/dados";
import { carregarPagina } from "./actions";
import { Vitrine } from "./vitrine";

type Busca = Awaited<PageProps<"/vitrine">["searchParams"]>;
const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const valorValido = (v: string) => (/^\d{1,6}([.,]\d{1,2})?$/.test(v) ? v : "");

export default function PaginaVitrine({ searchParams }: PageProps<"/vitrine">) {
  return (
    <div className="mx-auto max-w-screen-2xl space-y-4">
      <Suspense fallback={<EstadoCarregando linhas={6} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// Filtros vêm do endereço da página; o que não é válido é ignorado.
function lerFiltros(busca: Busca): FiltrosVitrine {
  const um = (k: string, lista: object) => (primeiro(busca[k]) in lista ? primeiro(busca[k]) : "");
  return {
    q: primeiro(busca.q).slice(0, 100),
    marca: /^[0-9a-f-]{36}$/i.test(primeiro(busca.marca)) ? primeiro(busca.marca) : "",
    tipo: um("tipo", { ...TIPOS, kit: "Kit" }),
    genero: um("genero", GENEROS),
    concentracao: um("concentracao", CONCENTRACOES),
    volume: um("volume", VOLUMES),
    preco_min: valorValido(primeiro(busca.preco_min)),
    preco_max: valorValido(primeiro(busca.preco_max)),
    estoque: primeiro(busca.estoque) === "1",
    ordem: um("ordem", ORDENS) || "vendidos",
  };
}

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await exigirLoja();
  const filtros = lerFiltros(await searchParams);
  const supabase = await criarClienteServidor();
  const [pagina, { data: carrinho }, { resumo }, { marcas }] = await Promise.all([
    carregarPagina(filtros, 0),
    supabase.rpc("carrinho_atual"),
    carregarResumoCaixa(),
    carregarMarcas(),
  ]);
  if (pagina.erro) return <EstadoErro titulo="Não foi possível carregar a vitrine." />;

  return (
    <Vitrine
      key={JSON.stringify(filtros)}
      filtros={filtros}
      inicial={pagina}
      carrinhoInicial={normalizarCarrinho(carrinho)}
      caixaAberto={Boolean(resumo)}
      marcas={marcas.filter((m) => m.ativo).map((m) => ({ id: m.id, nome: m.nome }))}
      gestao={sessao.papel !== "caixa"}
    />
  );
}
