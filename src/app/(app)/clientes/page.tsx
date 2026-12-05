import { Suspense } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/components/estados";
import { CabecalhoOrdenavel } from "@/components/cabecalho-ordenavel";
import { lerOrdem, ordenar } from "@/lib/ordenacao";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarMoeda } from "@/lib/formatos";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormularioCliente } from "./componentes";
import { FormularioFiltro } from "@/components/formulario-filtro";

export default function PaginaClientes({ searchParams }: PageProps<"/clientes">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const COLUNAS = ["nome", "fiado"] as const;
const telefone = (t: string | null) => (t ? t.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3") : "");

async function Conteudo({ searchParams }: { searchParams: PageProps<"/clientes">["searchParams"] }) {
  await exigirLoja();
  const busca = await searchParams;
  const termo = ((Array.isArray(busca.q) ? busca.q[0] : busca.q) ?? "").slice(0, 100);
  const fiado = (Array.isArray(busca.fiado) ? busca.fiado[0] : busca.fiado) === "1";
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("buscar_clientes", { p_termo: termo, p_limite: 100 });
  const ordem = lerOrdem(busca, COLUNAS, { coluna: "nome", dir: "asc" });
  const clientes = ordenar(
    (data ?? []).filter((c) => !fiado || Number(c.fiado_aberto) > 0),
    ordem,
    { nome: (c) => c.nome, fiado: (c) => Number(c.fiado_aberto) || null },
  );
  const cab = { ordem, caminho: "/clientes", busca };

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl">Clientes</h1>
          <p className="text-sm text-muted-foreground">Cadastro, contato e fiado em aberto.</p>
        </div>
        <FormularioCliente />
      </header>
      <FormularioFiltro action="/clientes" cartao role="search">
        <div className="col-span-2 space-y-1.5 sm:min-w-60 sm:flex-1">
          <Label htmlFor="q">Buscar</Label>
          <div className="relative">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-texto-suave" aria-hidden />
            <Input id="q" name="q" defaultValue={termo} placeholder="Nome, telefone ou CPF" className="h-9 pl-8" />
          </div>
        </div>
        {fiado && <input type="hidden" name="fiado" value="1" />}
        <Button type="submit" variant="outline" className="h-9">
          Buscar
        </Button>
        <Button asChild variant={fiado ? "secondary" : "ghost"} className="h-9">
          <Link href={fiado ? "/clientes" : "/clientes?fiado=1"}>Só com fiado</Link>
        </Button>
      </FormularioFiltro>
      {error ? (
        <EstadoErro titulo="Não foi possível carregar os clientes." />
      ) : !clientes.length ? (
        <EstadoVazio
          titulo={termo || fiado ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"}
          descricao={termo || fiado ? "Confira a busca." : "Clientes entram pelo PDV ou pelo botão Novo cliente."}
        />
      ) : (
        <Card className="shadow-card">
          <CardContent>
            <Table fixo>
              <TableHeader>
                <TableRow>
                  <CabecalhoOrdenavel coluna="nome" rotulo="Cliente" {...cab} />
                  <TableHead>Telefone</TableHead>
                  <TableHead>E-mail</TableHead>
                  <CabecalhoOrdenavel coluna="fiado" rotulo="Fiado em aberto" inicio="desc" direita {...cab} />
                </TableRow>
              </TableHeader>
              <TableBody>
                {clientes.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <Link href={`/clientes/${c.id}`} className="font-medium hover:underline">
                        {c.nome}
                      </Link>
                    </TableCell>
                    <TableCell>{telefone(c.telefone)}</TableCell>
                    <TableCell>{c.email}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {Number(c.fiado_aberto) > 0 ? (
                        <span className="inline-flex items-center gap-2">
                          {c.fiado_vencido && (
                            <Badge variant="outline" className="border-warning/40 bg-warning-bg text-warning">
                              Vencido
                            </Badge>
                          )}
                          {formatarMoeda(Number(c.fiado_aberto))}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
