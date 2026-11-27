"use client";

import { useActionState } from "react";
import { CheckCircle2, Clock, Send, Store, UserRoundX } from "lucide-react";
import { BotaoEnviar, CampoTexto, MensagemFormulario } from "@/components/formulario";
import { EstadoVazio } from "@/components/estados";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarData } from "@/lib/formatos";
import { LinkCopiavel } from "@/app/(app)/equipe/componentes";
import type { EstadoConvite } from "@/app/(app)/equipe/actions";
import { criarLoja, reenviarConviteDono } from "./actions";

export type TenantLinha = {
  tenant_id: string;
  nome: string;
  criado_em: string;
  estado_loja: string;
  etapa_concluida: number | null;
  email_dono: string | null;
  convite_dono: string | null;
  convite_expira_em: string | null;
};

export function FormCriarLoja() {
  const [estado, acao] = useActionState(criarLoja, {} as EstadoConvite);
  return (
    <form action={acao} className="space-y-4" noValidate>
      <MensagemFormulario estado={estado} />
      {estado.link && <LinkCopiavel link={estado.link} />}
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
        <CampoTexto
          id="nome"
          rotulo="Nome da loja"
          obrigatorio
          key={`nome-${estado.sucesso ?? ""}`}
          defaultValue={estado.sucesso ? "" : estado.valores?.nome}
          erro={estado.campos?.nome}
        />
        <CampoTexto
          id="email"
          rotulo="E-mail do dono"
          type="email"
          obrigatorio
          key={`email-${estado.sucesso ?? ""}`}
          defaultValue={estado.sucesso ? "" : estado.valores?.email}
          erro={estado.campos?.email}
        />
        <div className="sm:pt-[22px]">
          <BotaoEnviar className="w-full">
            <Store aria-hidden />
            Criar loja e convidar
          </BotaoEnviar>
        </div>
      </div>
    </form>
  );
}

function SituacaoLoja({ t }: { t: TenantLinha }) {
  if (t.estado_loja === "ativo") {
    return (
      <Badge variant="outline" className="gap-1 border-success/40 bg-success-bg text-success">
        <CheckCircle2 className="size-3" aria-hidden />
        Ativa
      </Badge>
    );
  }
  if (t.estado_loja === "configurando") {
    return (
      <Badge variant="outline" className="gap-1">
        <Clock className="size-3" aria-hidden />
        Configurando · etapa {t.etapa_concluida ?? 1} de 8
      </Badge>
    );
  }
  if (t.convite_dono === "expirado") {
    return (
      <Badge variant="outline" className="gap-1 border-warning/40 bg-warning-bg text-warning">
        <UserRoundX className="size-3" aria-hidden />
        Convite do dono vencido
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1">
      <Clock className="size-3" aria-hidden />
      Aguardando o dono{t.convite_expira_em ? ` até ${formatarData(t.convite_expira_em)}` : ""}
    </Badge>
  );
}

function Reenviar({ t }: { t: TenantLinha }) {
  const [estado, acao] = useActionState(reenviarConviteDono, {} as EstadoConvite);
  return (
    <div className="space-y-2">
      <form action={acao} className="flex justify-end">
        <input type="hidden" name="tenant_id" value={t.tenant_id} />
        <input type="hidden" name="nome" value={t.nome} />
        <BotaoEnviar size="sm" variant="outline">
          <Send aria-hidden />
          Reenviar convite
        </BotaoEnviar>
      </form>
      <MensagemFormulario estado={estado.erro ? estado : undefined} />
      {estado.link && <LinkCopiavel link={estado.link} />}
    </div>
  );
}

export function TabelaLojas({ tenants }: { tenants: TenantLinha[] }) {
  if (!tenants.length) {
    return <EstadoVazio titulo="Nenhuma loja criada" descricao="Crie a primeira loja pelo formulário acima." />;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Loja</TableHead>
          <TableHead>Dono</TableHead>
          <TableHead>Situação</TableHead>
          <TableHead className="text-right">Ações</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tenants.map((t) => (
          <TableRow key={t.tenant_id}>
            <TableCell>
              <p className="font-medium">{t.nome}</p>
              <p className="text-xs text-muted-foreground">Criada em {formatarData(t.criado_em)}</p>
            </TableCell>
            <TableCell>{t.email_dono ?? "—"}</TableCell>
            <TableCell>
              <SituacaoLoja t={t} />
            </TableCell>
            <TableCell>{t.estado_loja === "aguardando_dono" && <Reenviar t={t} />}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
