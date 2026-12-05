"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Search, Tags } from "lucide-react";
import { BotaoEnviar, MensagemFormulario, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TIPOS } from "@/lib/catalogo";
import { renomearMarca } from "./actions";
import { FormularioFiltro } from "@/components/formulario-filtro";

const TODOS = "todos";

// Filtros por GET: o endereço guarda a busca, e o leitor de código de barras
// digita no campo e aperta Enter.
export function FiltrosProdutos({
  termo,
  marca,
  tipo,
  situacao,
  marcas,
  podeVerInativos,
}: {
  termo: string;
  marca: string;
  tipo: string;
  situacao: string;
  marcas: { id: string; nome: string }[];
  podeVerInativos: boolean;
}) {
  const [valores, setValores] = useState({ marca: marca || TODOS, tipo: tipo || TODOS, situacao });
  return (
    <FormularioFiltro action="/produtos" className="flex flex-wrap items-end gap-3" role="search">
      <div className="min-w-60 flex-1 space-y-1.5">
        <Label htmlFor="q">Buscar</Label>
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-texto-suave" aria-hidden />
          <Input id="q" name="q" defaultValue={termo} placeholder="Nome, marca, EAN ou código" className="h-9 pl-8" autoFocus />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filtro-marca">Marca</Label>
        <input type="hidden" name="marca" value={valores.marca === TODOS ? "" : valores.marca} />
        <Select value={valores.marca} onValueChange={(v) => setValores((s) => ({ ...s, marca: v }))}>
          <SelectTrigger id="filtro-marca" className="h-9 w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todas</SelectItem>
            {marcas.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="filtro-tipo">Tipo</Label>
        <input type="hidden" name="tipo" value={valores.tipo === TODOS ? "" : valores.tipo} />
        <Select value={valores.tipo} onValueChange={(v) => setValores((s) => ({ ...s, tipo: v }))}>
          <SelectTrigger id="filtro-tipo" className="h-9 w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos</SelectItem>
            {Object.entries(TIPOS).map(([codigo, nome]) => (
              <SelectItem key={codigo} value={codigo}>
                {nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {podeVerInativos && (
        <div className="space-y-1.5">
          <Label htmlFor="filtro-situacao">Situação</Label>
          <input type="hidden" name="situacao" value={valores.situacao} />
          <Select value={valores.situacao} onValueChange={(v) => setValores((s) => ({ ...s, situacao: v }))}>
            <SelectTrigger id="filtro-situacao" className="h-9 w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ativos">Ativos</SelectItem>
              <SelectItem value="inativos">Inativos</SelectItem>
              <SelectItem value="todos">Todos</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      <Button type="submit" variant="outline" className="h-9">
        Buscar
      </Button>
      {(termo || marca || tipo || situacao !== "ativos") && (
        <Button asChild variant="ghost" className="h-9">
          <Link href="/produtos">Limpar</Link>
        </Button>
      )}
    </FormularioFiltro>
  );
}

function RenomearMarca({ marca }: { marca: { id: string; nome: string } }) {
  const [estado, acao] = useActionState(renomearMarca, {} as EstadoFormulario);
  return (
    <form action={acao} className="space-y-1" noValidate>
      <input type="hidden" name="id" value={marca.id} />
      <div className="flex items-center gap-2">
        <Label htmlFor={`marca-${marca.id}`} className="sr-only">
          Nome da marca {marca.nome}
        </Label>
        <Input
          id={`marca-${marca.id}`}
          name="nome"
          defaultValue={estado.valores?.nome ?? marca.nome}
          className="h-9"
          aria-invalid={Boolean(estado.campos?.nome) || undefined}
        />
        <BotaoEnviar size="sm" variant="outline">
          Salvar
        </BotaoEnviar>
      </div>
      {estado.campos?.nome && <p className="text-xs text-destructive">{estado.campos.nome}</p>}
      <MensagemFormulario estado={estado.campos ? undefined : estado} />
    </form>
  );
}

export function DialogoMarcas({ marcas }: { marcas: { id: string; nome: string }[] }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Tags aria-hidden />
          Marcas
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Marcas</DialogTitle>
          <DialogDescription>
            Novas marcas entram pelo cadastro do produto ou pela planilha. Aqui você corrige a escrita.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-96 overflow-y-auto">
          <ListaMarcas marcas={marcas} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Lista para corrigir a escrita das marcas: na janela de Produtos e em Configurações › Marcas.
export function ListaMarcas({ marcas }: { marcas: { id: string; nome: string }[] }) {
  if (!marcas.length) return <p className="text-sm text-muted-foreground">Nenhuma marca cadastrada ainda.</p>;
  return (
    <ul className="space-y-3">
      {marcas.map((m) => (
        <li key={m.id}>
          <RenomearMarca marca={m} />
        </li>
      ))}
    </ul>
  );
}
