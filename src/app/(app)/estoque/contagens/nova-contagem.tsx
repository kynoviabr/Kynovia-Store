"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ClipboardList, FileSpreadsheet } from "lucide-react";
import { BotaoEnviar, Campo, MensagemFormulario, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TIPOS } from "@/lib/catalogo";
import type { Local } from "@/lib/estoque";
import { abrirContagem } from "../actions";

const TODOS = "todos";

export function NovaContagem({ locais, marcas, tipoInicial }: { locais: Local[]; marcas: { id: string; nome: string }[]; tipoInicial: "inicial" | "periodica" }) {
  const [estado, acao] = useActionState(abrirContagem, {} as EstadoFormulario);
  const [valores, setValores] = useState({
    tipo: tipoInicial,
    local: locais.find((l) => l.padrao)?.id ?? locais[0]?.id ?? "",
    marca: TODOS,
    tipo_produto: TODOS,
  });
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>
          <ClipboardList aria-hidden />
          Nova contagem
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Nova contagem</DialogTitle>
          <DialogDescription>Abra a contagem e bipe os produtos. Qualquer pessoa da equipe pode ajudar a bipar.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="tipo" value={valores.tipo} />
          <input type="hidden" name="local" value={valores.local} />
          <input type="hidden" name="marca" value={valores.marca === TODOS ? "" : valores.marca} />
          <input type="hidden" name="tipo_produto" value={valores.tipo_produto === TODOS ? "" : valores.tipo_produto} />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Tipo</legend>
            <RadioGroup value={valores.tipo} onValueChange={(v) => setValores((s) => ({ ...s, tipo: v as "inicial" | "periodica" }))}>
              <div className="flex items-start gap-2">
                <RadioGroupItem id="tipo-inicial" value="inicial" className="mt-0.5" />
                <Label htmlFor="tipo-inicial" className="block font-normal">
                  <span className="block font-medium">Contagem inicial</span>
                  <span className="block text-muted-foreground">Para começar a usar o estoque. Só os produtos bipados entram.</span>
                </Label>
              </div>
              <div className="flex items-start gap-2">
                <RadioGroupItem id="tipo-periodica" value="periodica" className="mt-0.5" />
                <Label htmlFor="tipo-periodica" className="block font-normal">
                  <span className="block font-medium">Conferência</span>
                  <span className="block text-muted-foreground">Confere o que o sistema diz. Produto não bipado conta como zero.</span>
                </Label>
              </div>
            </RadioGroup>
          </fieldset>
          <Campo id="contagem-local" rotulo="Local" obrigatorio>
            <Select value={valores.local} onValueChange={(v) => setValores((s) => ({ ...s, local: v }))}>
              <SelectTrigger id="contagem-local" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {locais.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          {valores.tipo === "periodica" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo id="contagem-marca" rotulo="Só da marca" ajuda="Opcional, para contar por partes.">
                <Select value={valores.marca} onValueChange={(v) => setValores((s) => ({ ...s, marca: v }))}>
                  <SelectTrigger id="contagem-marca" className="h-9 w-full">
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
              </Campo>
              <Campo id="contagem-tipo" rotulo="Só do tipo">
                <Select value={valores.tipo_produto} onValueChange={(v) => setValores((s) => ({ ...s, tipo_produto: v }))}>
                  <SelectTrigger id="contagem-tipo" className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todos</SelectItem>
                    {Object.entries(TIPOS).map(([c, n]) => (
                      <SelectItem key={c} value={c}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Campo>
            </div>
          )}
          {valores.tipo === "inicial" && (
            <p className="flex items-center gap-2 text-sm">
              <FileSpreadsheet className="size-4 text-texto-suave" aria-hidden />
              Já tem tudo numa planilha?{" "}
              <Link href="/estoque/contagens/importar" className="font-medium underline">
                Importar a contagem inicial
              </Link>
            </p>
          )}
          <MensagemFormulario estado={estado} />
          <BotaoEnviar className="w-full">Abrir contagem</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}
