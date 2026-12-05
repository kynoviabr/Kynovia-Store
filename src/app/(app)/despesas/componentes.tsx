"use client";

import { useActionState, useState } from "react";
import { Ban, Download, Plus, Repeat, Tags } from "lucide-react";
import { EnvioFoto } from "@/components/envio-foto";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, useDialogoComAcao, type EstadoFormulario } from "@/components/formulario";
import { MenuAcoesLinha } from "@/components/menu-acoes-linha";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { baixarCsv } from "@/lib/planilha";
import { valorParaCampo } from "@/lib/pdv";
import { cancelarDespesa, pagarDespesa, salvarCategoria, salvarDespesa, salvarRecorrente } from "./actions";

export type Categoria = { id: string; nome: string; grupo: string; ativa: boolean };
export type Forma = { id: string; nome: string; tipo: string };

const inicial: EstadoFormulario = {};
export const GRUPOS: Record<string, string> = {
  despesa: "Despesa (entra no DRE)",
  mercadoria: "Compra de mercadoria (fora do DRE)",
  retirada: "Retirada do dono (abaixo do resultado)",
};

function SelectCategoria({ categorias, valor, aoMudar, erro }: { categorias: Categoria[]; valor: string; aoMudar: (v: string) => void; erro?: string }) {
  return (
    <Campo id="categoria" rotulo="Categoria" obrigatorio erro={erro}>
      <input type="hidden" name="categoria" value={valor} />
      <Select value={valor} onValueChange={aoMudar}>
        <SelectTrigger id="categoria" className="h-9 w-full" aria-invalid={Boolean(erro) || undefined}>
          <SelectValue placeholder="Escolha" />
        </SelectTrigger>
        <SelectContent>
          {categorias
            .filter((c) => c.ativa)
            .map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.nome}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </Campo>
  );
}

function SelectForma({ formas, valor, aoMudar, erro }: { formas: Forma[]; valor: string; aoMudar: (v: string) => void; erro?: string }) {
  return (
    <Campo id="forma" rotulo="Como foi pago" obrigatorio erro={erro}>
      <input type="hidden" name="forma" value={valor} />
      <Select value={valor} onValueChange={aoMudar}>
        <SelectTrigger id="forma" className="h-9 w-full">
          <SelectValue placeholder="Escolha" />
        </SelectTrigger>
        <SelectContent>
          {formas.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              {f.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Campo>
  );
}

export function NovaDespesa({ categorias, formas, tenantId, hoje, caixaAberto }: { categorias: Categoria[]; formas: Forma[]; tenantId: string; hoje: string; caixaAberto: boolean }) {
  const [estado, acao] = useActionState(salvarDespesa, inicial);
  const dialogo = useDialogoComAcao(estado);
  const [id, setId] = useState(() => crypto.randomUUID());
  const [categoria, setCategoria] = useState(estado.valores?.categoria ?? "");
  const [paga, setPaga] = useState(true);
  const [forma, setForma] = useState(formas.find((f) => f.tipo === "pix")?.id ?? formas[0]?.id ?? "");
  const [comprovante, setComprovante] = useState("");
  const erros = estado.campos ?? {};
  const dinheiro = formas.find((f) => f.id === forma)?.tipo === "dinheiro";
  return (
    <Dialog
      {...dialogo}
      onOpenChange={(abrir) => {
        dialogo.onOpenChange(abrir);
        if (abrir) {
          setId(crypto.randomUUID());
          setComprovante("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden />
          Nova despesa
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading">Nova despesa</DialogTitle>
          <DialogDescription>Paga entra no DRE na data do pagamento. A pagar só entra quando for paga.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="comprovante_path" value={comprovante} />
          <SelectCategoria categorias={categorias} valor={categoria} aoMudar={setCategoria} erro={erros.categoria} />
          <CampoTexto id="descricao" rotulo="Descrição" obrigatorio maxLength={120} defaultValue={estado.valores?.descricao} erro={erros.descricao} />
          <CampoTexto id="valor" rotulo="Valor (R$)" obrigatorio inputMode="decimal" defaultValue={estado.valores?.valor} erro={erros.valor} />
          <div className="flex items-center gap-2">
            <Checkbox id="paga" name="paga" checked={paga} onCheckedChange={(v) => setPaga(v === true)} />
            <Label htmlFor="paga" className="font-normal">
              Já foi paga
            </Label>
          </div>
          {paga ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoTexto id="data_pagamento" rotulo="Data do pagamento" type="date" obrigatorio max={hoje} defaultValue={estado.valores?.data_pagamento ?? hoje} erro={erros.data_pagamento} />
              <SelectForma formas={formas} valor={forma} aoMudar={setForma} erro={erros.forma} />
              {dinheiro && (
                <div className="sm:col-span-2">
                  <div className="flex items-start gap-2">
                    <Checkbox id="saiu_do_caixa" name="saiu_do_caixa" disabled={!caixaAberto} />
                    <Label htmlFor="saiu_do_caixa" className="block font-normal">
                      <span className="block font-medium">Saiu do caixa</span>
                      <span className="block text-muted-foreground">
                        {caixaAberto ? "Registra uma sangria no caixa aberto, para o fechamento bater." : "Abra o caixa para tirar da gaveta."}
                      </span>
                    </Label>
                  </div>
                  {erros.saiu_do_caixa && <p className="mt-1 text-xs text-destructive">{erros.saiu_do_caixa}</p>}
                </div>
              )}
            </div>
          ) : (
            <CampoTexto id="vencimento" rotulo="Vencimento" type="date" obrigatorio defaultValue={estado.valores?.vencimento} erro={erros.vencimento} />
          )}
          <Campo id="observacao" rotulo="Observação" ajuda="Opcional.">
            <Textarea id="observacao" name="observacao" maxLength={300} rows={2} defaultValue={estado.valores?.observacao} />
          </Campo>
          <EnvioFoto
            bucket="despesas"
            pasta={`${tenantId}/despesa/${id}`}
            rotulo="Comprovante"
            descricao="Comprovante da despesa"
            caminho={comprovante}
            urlInicial={null}
            aoEnviar={setComprovante}
          />
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Salvar</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PagarDespesa({ id, descricao, valor, formas, hoje, caixaAberto }: { id: string; descricao: string; valor: number; formas: Forma[]; hoje: string; caixaAberto: boolean }) {
  const [estado, acao] = useActionState(pagarDespesa, inicial);
  const dialogo = useDialogoComAcao(estado);
  const [forma, setForma] = useState(formas.find((f) => f.tipo === "pix")?.id ?? formas[0]?.id ?? "");
  const dinheiro = formas.find((f) => f.id === forma)?.tipo === "dinheiro";
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button size="sm">Pagar</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Pagar {descricao}</DialogTitle>
          <DialogDescription>Informe o valor pago de fato. Ele entra no DRE na data do pagamento.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="id" value={id} />
          <CampoTexto id="valor" rotulo="Valor pago (R$)" obrigatorio inputMode="decimal" defaultValue={estado.valores?.valor ?? valorParaCampo(valor)} erro={estado.campos?.valor} />
          <CampoTexto id="data_pagamento" rotulo="Data do pagamento" type="date" obrigatorio max={hoje} defaultValue={estado.valores?.data_pagamento ?? hoje} erro={estado.campos?.data_pagamento} />
          <SelectForma formas={formas} valor={forma} aoMudar={setForma} erro={estado.campos?.forma} />
          {dinheiro && (
            <div className="flex items-start gap-2">
              <Checkbox id="saiu_do_caixa" name="saiu_do_caixa" disabled={!caixaAberto} />
              <Label htmlFor="saiu_do_caixa" className="block font-normal">
                <span className="block font-medium">Saiu do caixa</span>
                <span className="block text-muted-foreground">{caixaAberto ? "Registra a sangria junto." : "Abra o caixa para tirar da gaveta."}</span>
              </Label>
            </div>
          )}
          {estado.campos?.saiu_do_caixa && <p className="text-xs text-destructive">{estado.campos.saiu_do_caixa}</p>}
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Registrar pagamento</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CancelarDespesa({ id, descricao }: { id: string; descricao: string }) {
  const [estado, acao] = useActionState(cancelarDespesa, inicial);
  const dialogo = useDialogoComAcao(estado);
  // Cancelar é ação secundária: fica no menu "⋯" da linha e abre a confirmação.
  return (
    <>
      <MenuAcoesLinha rotulo={descricao} acoes={[{ rotulo: "Cancelar despesa", icone: Ban, destrutiva: true, aoEscolher: () => dialogo.onOpenChange(true) }]} />
      <Dialog {...dialogo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading">Cancelar {descricao}</DialogTitle>
            <DialogDescription>A despesa sai do DRE e das contas a pagar. Se ela gerou sangria, o caixa não muda.</DialogDescription>
          </DialogHeader>
          <form action={acao} className="space-y-4" noValidate>
            <input type="hidden" name="id" value={id} />
            <Campo id="motivo" rotulo="Motivo" obrigatorio erro={estado.campos?.motivo}>
              <Textarea id="motivo" name="motivo" maxLength={300} defaultValue={estado.valores?.motivo} />
            </Campo>
            <MensagemFormulario estado={estado.erro ? estado : undefined} />
            <BotaoEnviar variant="destructive" className="w-full">
              Cancelar despesa
            </BotaoEnviar>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function FormularioRecorrente({
  categorias,
  recorrente,
}: {
  categorias: Categoria[];
  recorrente?: { id: string; categoria_id: string; descricao: string; valor_previsto: number; dia_vencimento: number; valor_fixo: boolean; ativa: boolean };
}) {
  const [estado, acao] = useActionState(salvarRecorrente, inicial);
  const dialogo = useDialogoComAcao(estado);
  const [categoria, setCategoria] = useState(recorrente?.categoria_id ?? "");
  const erros = estado.campos ?? {};
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        {recorrente ? (
          <Button size="sm" variant="outline">
            Editar
          </Button>
        ) : (
          <Button variant="outline">
            <Repeat aria-hidden />
            Nova recorrente
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">{recorrente ? "Editar recorrente" : "Nova despesa recorrente"}</DialogTitle>
          <DialogDescription>Todo mês vira uma conta a pagar, no dia escolhido. Dia 31 vira o último dia de meses mais curtos.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          {recorrente && <input type="hidden" name="id" value={recorrente.id} />}
          {recorrente && <input type="hidden" name="editando" value="1" />}
          <SelectCategoria categorias={categorias} valor={categoria} aoMudar={setCategoria} erro={erros.categoria} />
          <CampoTexto id="descricao" rotulo="Descrição" obrigatorio maxLength={120} defaultValue={estado.valores?.descricao ?? recorrente?.descricao} erro={erros.descricao} />
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoTexto
              id="valor"
              rotulo="Valor previsto (R$)"
              obrigatorio
              inputMode="decimal"
              defaultValue={estado.valores?.valor ?? (recorrente ? valorParaCampo(recorrente.valor_previsto) : "")}
              erro={erros.valor}
            />
            <CampoTexto
              id="dia_vencimento"
              rotulo="Dia do vencimento"
              obrigatorio
              inputMode="numeric"
              defaultValue={estado.valores?.dia_vencimento ?? (recorrente ? String(recorrente.dia_vencimento) : "")}
              erro={erros.dia_vencimento}
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="valor_fixo" name="valor_fixo" defaultChecked={recorrente?.valor_fixo ?? true} />
            <Label htmlFor="valor_fixo" className="font-normal">
              Valor fixo (desmarque para contas que variam, como a de luz)
            </Label>
          </div>
          {recorrente && (
            <div className="flex items-center gap-2">
              <Checkbox id="ativa" name="ativa" defaultChecked={recorrente.ativa} />
              <Label htmlFor="ativa" className="font-normal">
                Ativa
              </Label>
            </div>
          )}
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Salvar</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LinhaCategoria({ categoria }: { categoria?: Categoria }) {
  const [estado, acao] = useActionState(salvarCategoria, inicial);
  const [grupo, setGrupo] = useState(categoria?.grupo ?? "despesa");
  return (
    <form action={acao} className="space-y-1" noValidate>
      {categoria && <input type="hidden" name="id" value={categoria.id} />}
      {categoria && <input type="hidden" name="editando" value="1" />}
      <input type="hidden" name="grupo" value={grupo} />
      <div className="flex flex-wrap items-center gap-2">
        <Input
          name="nome"
          aria-label={categoria ? `Nome da categoria ${categoria.nome}` : "Nome da nova categoria"}
          placeholder={categoria ? undefined : "Nova categoria"}
          defaultValue={estado.valores?.nome ?? categoria?.nome}
          className="h-9 min-w-40 flex-1"
        />
        <Select value={grupo} onValueChange={setGrupo}>
          <SelectTrigger className="h-9 w-56" aria-label="Grupo">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(GRUPOS).map(([v, n]) => (
              <SelectItem key={v} value={v}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {categoria && (
          <label className="flex items-center gap-1 text-sm">
            <Checkbox name="ativa" defaultChecked={categoria.ativa} />
            Ativa
          </label>
        )}
        <BotaoEnviar size="sm" variant="outline">
          {categoria ? "Salvar" : "Adicionar"}
        </BotaoEnviar>
      </div>
      {estado.campos?.nome && <p className="text-xs text-destructive">{estado.campos.nome}</p>}
      <MensagemFormulario estado={estado.erro ? estado : undefined} />
    </form>
  );
}

export function Categorias({ categorias }: { categorias: Categoria[] }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Tags aria-hidden />
          Categorias
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-heading">Categorias de despesa</DialogTitle>
          <DialogDescription>O grupo decide onde a categoria aparece no DRE.</DialogDescription>
        </DialogHeader>
        <ListaCategorias categorias={categorias} />
      </DialogContent>
    </Dialog>
  );
}

// Categorias de despesa com a linha para criar uma nova: na janela de Despesas e em Configurações › Categorias.
export function ListaCategorias({ categorias }: { categorias: Categoria[] }) {
  return (
    <div className="space-y-3">
      {categorias.map((c) => (
        <LinhaCategoria key={`${c.id}-${c.nome}-${c.grupo}-${c.ativa}`} categoria={c} />
      ))}
      <LinhaCategoria key={`nova-${categorias.length}`} />
    </div>
  );
}

export function BaixarDespesas({ nome, linhas }: { nome: string; linhas: string[][] }) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => baixarCsv(nome, ["Data", "Categoria", "Descrição", "Forma", "Valor"], linhas)}
      disabled={!linhas.length}
    >
      <Download aria-hidden />
      Baixar planilha
    </Button>
  );
}

