"use client";

import { useActionState, useState, useTransition } from "react";
import { Check, Clock, Copy, Send, Trash2, UserMinus, XCircle } from "lucide-react";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, type EstadoFormulario } from "@/components/formulario";
import { EstadoVazio } from "@/components/estados";
import { MenuAcoesLinha } from "@/components/menu-acoes-linha";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarData, NOMES_PAPEL } from "@/lib/formatos";
import {
  cancelarConvite,
  convidar,
  reenviarConvite,
  removerUsuario,
  trocarPapel,
  type EstadoConvite,
} from "./actions";

export type ConviteLinha = {
  id: string;
  email: string;
  papel: string;
  estado: string;
  expira_em: string;
  novo_pedido_em: string | null;
};

export type MembroLinha = {
  id: string;
  usuario_id: string;
  email: string;
  nome: string | null;
  papel: string;
};

export function LinkCopiavel({ link }: { link: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-md border bg-subtle p-2">
      <code className="min-w-0 flex-1 truncate text-xs">{link}</code>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={async () => {
          await navigator.clipboard.writeText(link);
          setCopiado(true);
        }}
      >
        {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copiado ? "Copiado" : "Copiar link"}
      </Button>
    </div>
  );
}

// Formulário de convite: usado na tela de equipe e na etapa 4 do onboarding.
export function FormConvidar({ papeis = ["gerente", "caixa", "dono"] }: { papeis?: string[] }) {
  const [estado, acao] = useActionState(convidar, {} as EstadoConvite);
  // Controlado: o reset do formulário pelo React 19 não apaga a escolha.
  const [papel, setPapel] = useState(papeis[0]);
  return (
    <form action={acao} className="space-y-4" noValidate>
      <MensagemFormulario estado={estado} />
      {estado.link && <LinkCopiavel link={estado.link} />}
      <div className="grid gap-4 sm:grid-cols-[1fr_180px_auto] sm:items-start">
        <CampoTexto
          id="email"
          rotulo="E-mail da pessoa"
          type="email"
          obrigatorio
          key={estado.sucesso ?? "form"}
          defaultValue={estado.sucesso ? "" : estado.valores?.email}
          erro={estado.campos?.email}
        />
        <Campo id="papel" rotulo="Papel" obrigatorio erro={estado.campos?.papel}>
          <Select name="papel" value={papel} onValueChange={setPapel} required>
            <SelectTrigger id="papel" className="h-9 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {papeis.map((p) => (
                <SelectItem key={p} value={p}>
                  {NOMES_PAPEL[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        <div className="sm:pt-[22px]">
          <BotaoEnviar className="w-full">
            <Send aria-hidden />
            Convidar
          </BotaoEnviar>
        </div>
      </div>
    </form>
  );
}

function EstadoDoConvite({ convite }: { convite: ConviteLinha }) {
  if (convite.estado === "expirado") {
    return (
      <Badge variant="outline" className="gap-1 border-warning/40 bg-warning-bg text-warning">
        <Clock className="size-3" aria-hidden />
        Vencido
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1">
      <Clock className="size-3" aria-hidden />
      Pendente até {formatarData(convite.expira_em)}
    </Badge>
  );
}

// Ações do convite no menu "⋯" da linha (Fase 2, item 11).
function AcoesConvite({ convite }: { convite: ConviteLinha }) {
  const [estadoReenvio, reenviar, reenviando] = useActionState(reenviarConvite, {} as EstadoConvite);
  const [estadoCancelar, cancelar, cancelando] = useActionState(cancelarConvite, {} as EstadoFormulario);
  const [, iniciar] = useTransition();
  const enviar = (acao: (f: FormData) => void) => () => {
    const f = new FormData();
    f.set("convite_id", convite.id);
    iniciar(() => acao(f));
  };
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <MenuAcoesLinha
          rotulo={`convite de ${convite.email}`}
          carregando={reenviando || cancelando}
          acoes={[
            { rotulo: "Reenviar convite", icone: Send, aoEscolher: enviar(reenviar) },
            { rotulo: "Cancelar convite", icone: XCircle, destrutiva: true, aoEscolher: enviar(cancelar) },
          ]}
        />
      </div>
      <MensagemFormulario estado={estadoReenvio.erro ? estadoReenvio : estadoCancelar.erro ? estadoCancelar : undefined} />
      {estadoReenvio.link && <LinkCopiavel link={estadoReenvio.link} />}
    </div>
  );
}

export function TabelaConvites({ convites }: { convites: ConviteLinha[] }) {
  if (!convites.length) {
    return <EstadoVazio titulo="Nenhum convite pendente" descricao="Convide gerente e caixas pelo formulário acima." />;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>E-mail</TableHead>
          <TableHead>Papel</TableHead>
          <TableHead>Situação</TableHead>
          <TableHead className="text-right"><span className="sr-only">Ações</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {convites.map((c) => (
          <TableRow key={c.id}>
            <TableCell className="font-medium">
              {c.email}
              {c.novo_pedido_em && (
                <span className="mt-1 block text-xs text-warning">Pediu novo convite em {formatarData(c.novo_pedido_em)}</span>
              )}
            </TableCell>
            <TableCell>{NOMES_PAPEL[c.papel]}</TableCell>
            <TableCell>
              <EstadoDoConvite convite={c} />
            </TableCell>
            <TableCell>
              <AcoesConvite convite={c} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function TrocarPapel({ membro }: { membro: MembroLinha }) {
  const [estado, acao] = useActionState(trocarPapel, {} as EstadoFormulario);
  return (
    <form action={acao} className="flex items-center justify-end gap-2">
      <input type="hidden" name="vinculo_id" value={membro.id} />
      <label htmlFor={`papel-${membro.id}`} className="sr-only">
        Papel de {membro.email}
      </label>
      <Select name="papel" defaultValue={membro.papel}>
        <SelectTrigger id={`papel-${membro.id}`} className="h-8 w-32">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {["dono", "gerente", "caixa"].map((p) => (
            <SelectItem key={p} value={p}>
              {NOMES_PAPEL[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <BotaoEnviar size="sm" variant="outline">
        Salvar
      </BotaoEnviar>
      {estado.erro && <p className="text-xs text-destructive">{estado.erro}</p>}
    </form>
  );
}

function RemoverMembro({ membro }: { membro: MembroLinha }) {
  const [estado, acao] = useActionState(removerUsuario, {} as EstadoFormulario);
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <MenuAcoesLinha
        rotulo={membro.nome ?? membro.email}
        acoes={[{ rotulo: "Remover da equipe", icone: UserMinus, destrutiva: true, aoEscolher: () => setAberto(true) }]}
      />
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="rounded-[var(--radius-modal)]">
          <DialogHeader>
            <DialogTitle>Remover {membro.nome ?? membro.email}?</DialogTitle>
            <DialogDescription>
              A pessoa perde o acesso à loja agora e é desconectada. Para voltar, ela precisa de um novo convite.
            </DialogDescription>
          </DialogHeader>
          <form action={acao} className="space-y-3">
            <input type="hidden" name="vinculo_id" value={membro.id} />
            <MensagemFormulario estado={estado.erro ? estado : undefined} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Manter na equipe
                </Button>
              </DialogClose>
              <BotaoEnviar variant="destructive">
                <Trash2 aria-hidden />
                Remover da equipe
              </BotaoEnviar>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function TabelaEquipe({ membros, usuarioAtual }: { membros: MembroLinha[]; usuarioAtual: string }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Pessoa</TableHead>
          <TableHead className="text-right">Papel</TableHead>
          <TableHead className="text-right"><span className="sr-only">Ações</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {membros.map((m) => {
          const voce = m.usuario_id === usuarioAtual;
          return (
            <TableRow key={m.id}>
              <TableCell>
                <p className="font-medium">
                  {m.nome ?? m.email}
                  {voce && <span className="ml-2 text-xs text-muted-foreground">(você)</span>}
                </p>
                {m.nome && <p className="text-xs text-muted-foreground">{m.email}</p>}
              </TableCell>
              <TableCell>
                <TrocarPapel membro={m} />
              </TableCell>
              <TableCell className="text-right">{!voce && <RemoverMembro membro={m} />}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
