"use client";

import { useActionState, useState } from "react";
import { Plus, UserRoundPen } from "lucide-react";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, useDialogoComAcao, type EstadoFormulario } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatarMoeda } from "@/lib/formatos";
import { definirPadrao, fecharMes, pagarComissao, salvarVendedor, trocarVendedor } from "./actions";

const inicial: EstadoFormulario = {};

export function FecharMes({ mes, rotulo, atual }: { mes: string; rotulo: string; atual: boolean }) {
  const [estado, acao] = useActionState(fecharMes, inicial);
  const dialogo = useDialogoComAcao(estado);
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button>Fechar {rotulo}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Fechar as comissões de {rotulo}</DialogTitle>
          <DialogDescription>
            Os números de cada vendedor ficam congelados. Depois do fechamento, nenhuma venda do mês troca de vendedor.
            {atual && " O mês ainda não acabou: vendas feitas depois de fechar não entram nesta comissão."}
          </DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4">
          <input type="hidden" name="mes" value={mes} />
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Confirmar fechamento</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PagarComissao({
  mes,
  vendedor,
  nome,
  valor,
  formas,
  hoje,
}: {
  mes: string;
  vendedor: string;
  nome: string;
  valor: number;
  formas: { id: string; nome: string }[];
  hoje: string;
}) {
  const [estado, acao] = useActionState(pagarComissao, inicial);
  const dialogo = useDialogoComAcao(estado);
  const [forma, setForma] = useState(formas.find((f) => f.nome.toLowerCase().includes("pix"))?.id ?? formas[0]?.id ?? "");
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Registrar pagamento
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Pagamento de {nome}</DialogTitle>
          <DialogDescription>Comissão de {formatarMoeda(valor)}. Entra no DRE como despesa de comissões, na data do pagamento.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="mes" value={mes} />
          <input type="hidden" name="vendedor" value={vendedor} />
          <input type="hidden" name="forma" value={forma} />
          <CampoTexto id="data" rotulo="Data do pagamento" type="date" obrigatorio max={hoje} defaultValue={hoje} erro={estado.campos?.data} />
          <Campo id="forma-pagamento" rotulo="Como foi pago" obrigatorio erro={estado.campos?.forma}>
            <Select value={forma} onValueChange={setForma}>
              <SelectTrigger id="forma-pagamento" className="h-9 w-full">
                <SelectValue />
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
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Registrar pagamento</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PercentualPadrao({ padrao }: { padrao: number }) {
  const [estado, acao] = useActionState(definirPadrao, inicial);
  return (
    <form action={acao} className="flex flex-wrap items-end gap-2" noValidate>
      <div className="w-48">
        <CampoTexto
          id="padrao"
          rotulo="Percentual padrão (%)"
          inputMode="decimal"
          defaultValue={estado.valores?.padrao ?? String(padrao).replace(".", ",")}
          erro={estado.campos?.padrao}
        />
      </div>
      <BotaoEnviar size="default" variant="outline" className="mb-[1px]">
        Salvar
      </BotaoEnviar>
      <div className="basis-full">
        <MensagemFormulario estado={estado.campos ? undefined : estado} />
      </div>
    </form>
  );
}

export function FormularioVendedor({
  vendedor,
}: {
  vendedor?: { id: string; nome: string; percentual: number | null; ativo: boolean; comLogin: boolean };
}) {
  const [estado, acao] = useActionState(salvarVendedor, inicial);
  const dialogo = useDialogoComAcao(estado);
  const [ativo, setAtivo] = useState(vendedor?.ativo ?? true);
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        {vendedor ? (
          <Button size="sm" variant="outline" aria-label={`Editar ${vendedor.nome}`}>
            Editar
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden />
            Vendedor sem acesso
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">{vendedor ? "Editar vendedor" : "Novo vendedor sem acesso"}</DialogTitle>
          <DialogDescription>
            {vendedor?.comLogin
              ? "Este vendedor é da equipe e entra no sistema. Para tirar o acesso, use a tela Equipe."
              : "Para quem vende mas não opera o caixa. O caixa escolhe o nome na venda."}
          </DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          {vendedor && <input type="hidden" name="id" value={vendedor.id} />}
          {vendedor && <input type="hidden" name="editando" value="1" />}
          <CampoTexto id="nome" rotulo="Nome" obrigatorio maxLength={80} defaultValue={estado.valores?.nome ?? vendedor?.nome} erro={estado.campos?.nome} />
          <CampoTexto
            id="percentual"
            rotulo="Percentual de comissão (%)"
            inputMode="decimal"
            defaultValue={estado.valores?.percentual ?? (vendedor?.percentual === null || vendedor?.percentual === undefined ? "" : String(vendedor.percentual).replace(".", ","))}
            erro={estado.campos?.percentual}
            ajuda="Em branco, vale o percentual padrão da loja. Vale para as próximas vendas."
          />
          {vendedor && !vendedor.comLogin && (
            <div className="flex items-center gap-2">
              <Checkbox id="ativo" name="ativo" checked={ativo} onCheckedChange={(v) => setAtivo(v === true)} />
              <Label htmlFor="ativo" className="font-normal">
                Ativo (aparece no PDV)
              </Label>
            </div>
          )}
          {vendedor?.comLogin && <input type="hidden" name="ativo" value={vendedor.ativo ? "on" : ""} />}
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Salvar</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TrocarVendedor({ venda, atual, vendedores }: { venda: string; atual: string | null; vendedores: { id: string; nome: string }[] }) {
  const [estado, acao] = useActionState(trocarVendedor, inicial);
  const dialogo = useDialogoComAcao(estado);
  const [vendedor, setVendedor] = useState(vendedores.find((v) => v.id !== atual)?.id ?? "");
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <UserRoundPen aria-hidden />
          Trocar vendedor
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Trocar o vendedor</DialogTitle>
          <DialogDescription>A comissão da venda passa para o novo vendedor, pelo percentual dele. A troca fica registrada.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="venda" value={venda} />
          <input type="hidden" name="vendedor" value={vendedor} />
          <Campo id="novo-vendedor" rotulo="Novo vendedor" obrigatorio erro={estado.campos?.vendedor}>
            <Select value={vendedor} onValueChange={setVendedor}>
              <SelectTrigger id="novo-vendedor" className="h-9 w-full">
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent>
                {vendedores.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <Campo id="motivo-troca" rotulo="Motivo" obrigatorio erro={estado.campos?.motivo}>
            <Textarea id="motivo-troca" name="motivo" maxLength={300} defaultValue={estado.valores?.motivo} />
          </Campo>
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Trocar vendedor</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}
