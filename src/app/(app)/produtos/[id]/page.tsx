import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio, SemPermissao } from "@/components/estados";
import { MensagemFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { carregarMarcas, carregarProduto, urlsDasFotos } from "../dados";
import { FormularioProduto } from "../formulario-produto";

export default function PaginaProduto({ params, searchParams }: PageProps<"/produtos/[id]">) {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/produtos">
          <ArrowLeft aria-hidden />
          Produtos
        </Link>
      </Button>
      <Suspense fallback={<EstadoCarregando linhas={6} />}>
        <Conteudo params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ params, searchParams }: Pick<PageProps<"/produtos/[id]">, "params" | "searchParams">) {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") {
    return <SemPermissao descricao="Só dono e gerente editam produtos." link={{ href: "/produtos", texto: "Ver produtos" }} />;
  }
  const { id } = await params;
  const { salvo } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <NaoEncontrado />;

  const [resultado, { marcas }] = await Promise.all([carregarProduto(id), carregarMarcas()]);
  if ("erro" in resultado) return <EstadoErro titulo="Não foi possível carregar o produto." />;
  if ("naoEncontrado" in resultado) return <NaoEncontrado />;
  // Kit tem tela própria, com os componentes.
  if (resultado.produto.tipo === "kit") redirect(`/produtos/kits/${id}`);
  const { produto, historico } = resultado;
  const fotos = await urlsDasFotos([produto.foto_path]);

  return (
    <>
      <header>
        <h1 className="text-2xl">{produto.nome}</h1>
        <p className="text-sm text-muted-foreground">{produto.marca || "Sem marca"}</p>
      </header>
      {salvo && <MensagemFormulario estado={{ sucesso: "Produto salvo." }} />}
      {/* key: depois de salvar, o formulário recomeça com os dados gravados. */}
      <FormularioProduto
        key={JSON.stringify(produto)}
        produto={produto}
        tenantId={sessao.tenantId}
        fotoUrl={fotos[produto.foto_path] ?? null}
        marcas={marcas.filter((m) => m.ativo).map((m) => m.nome)}
      />
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading">Histórico de preço e custo</CardTitle>
        </CardHeader>
        <CardContent>
          {historico.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quando</TableHead>
                  <TableHead>Variação</TableHead>
                  <TableHead>Campo</TableHead>
                  <TableHead className="text-right">Antes</TableHead>
                  <TableHead className="text-right">Depois</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historico.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell>{formatarDataHora(h.quando)}</TableCell>
                    <TableCell>{h.variacao}</TableCell>
                    <TableCell>{h.campo === "preco" ? "Preço de venda" : "Custo"}</TableCell>
                    <TableCell className="text-right">{h.valor_anterior === null ? "—" : formatarMoeda(h.valor_anterior)}</TableCell>
                    <TableCell className="text-right">{h.valor_novo === null ? "—" : formatarMoeda(h.valor_novo)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhuma mudança de preço ou custo ainda.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function NaoEncontrado() {
  return (
    <EstadoVazio
      titulo="Produto não encontrado"
      descricao="Ele pode ter sido removido da lista ou o link está errado."
      acao={
        <Button asChild variant="outline">
          <Link href="/produtos">Ver produtos</Link>
        </Button>
      }
    />
  );
}
