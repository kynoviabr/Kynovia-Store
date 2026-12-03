import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormularioVendedor, PercentualPadrao } from "../componentes";

export default function PaginaVendedores() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/comissoes" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Comissões
      </Link>
      <Suspense fallback={<EstadoCarregando linhas={4} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return <SemPermissao descricao="Só o dono cadastra vendedores e percentuais." link={{ href: "/comissoes", texto: "Ver comissões" }} />;
  const supabase = await criarClienteServidor();
  const [{ data: vendedores, error }, { data: loja }] = await Promise.all([
    supabase.from("vendedores").select("id, nome, usuario_id, percentual, ativo").order("ativo", { ascending: false }).order("nome"),
    supabase.from("lojas").select("comissao_padrao").maybeSingle(),
  ]);
  if (error) return <EstadoErro titulo="Não foi possível carregar os vendedores." />;
  const padrao = Number(loja?.comissao_padrao ?? 3);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">Vendedores</h1>
          <p className="text-sm text-muted-foreground">Quem aparece no PDV e o percentual de comissão de cada um.</p>
        </div>
        <FormularioVendedor />
      </header>
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="font-heading text-base">Percentual padrão da loja</CardTitle>
        </CardHeader>
        <CardContent>
          <PercentualPadrao padrao={padrao} />
          <p className="mt-2 text-xs text-muted-foreground">Vale para quem não tem percentual próprio. Mudanças valem para as próximas vendas.</p>
        </CardContent>
      </Card>
      <Card className="shadow-card">
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vendedor</TableHead>
                <TableHead>Acesso</TableHead>
                <TableHead className="text-right">Comissão</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(vendedores ?? []).map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-medium">{v.nome}</TableCell>
                  <TableCell>{v.usuario_id ? "Equipe" : <span className="text-muted-foreground">Sem acesso</span>}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {v.percentual === null ? (
                      <span className="text-muted-foreground">{String(padrao).replace(".", ",")}% (padrão)</span>
                    ) : (
                      `${String(v.percentual).replace(".", ",")}%`
                    )}
                  </TableCell>
                  <TableCell>
                    {v.ativo ? "Ativo" : (
                      <Badge variant="outline" className="text-muted-foreground">
                        Inativo
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <FormularioVendedor
                      key={`${v.nome}-${v.percentual}-${v.ativo}`}
                      vendedor={{ id: v.id, nome: v.nome, percentual: v.percentual === null ? null : Number(v.percentual), ativo: v.ativo, comLogin: Boolean(v.usuario_id) }}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
