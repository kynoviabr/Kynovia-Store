"use client";

import { useActionState, useState, useTransition } from "react";
import { Coins, Pencil, Plus } from "lucide-react";
import { BotaoEnviar, Campo, CampoTexto, MensagemFormulario, useDialogoComAcao, type EstadoFormulario } from "@/components/formulario";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatarMoeda } from "@/lib/formatos";
import { valorParaCampo, type FormaPagamento } from "@/lib/pdv";
import { useRouter } from "next/navigation";
import { ajustarCredito, receberFiado, salvarCliente, type DadosCliente } from "../pdv/actions";

export function FormularioCliente({ cliente }: { cliente?: DadosCliente & { id: string } }) {
  const [aberto, setAberto] = useState(false);
  const [dados, setDados] = useState<DadosCliente>(cliente ?? { nome: "", telefone: "", email: "", cpf: "", aceita_email: false, aceita_whatsapp: false });
  const [erro, setErro] = useState<{ mensagem: string; campo?: string } | null>(null);
  const [salvando, iniciar] = useTransition();
  const router = useRouter();

  function salvar() {
    setErro(null);
    iniciar(async () => {
      const r = await salvarCliente(dados);
      if (r.erro || !r.id) return setErro({ mensagem: r.erro ?? "Não foi possível salvar.", campo: r.campo });
      setAberto(false);
      if (cliente) router.refresh();
      else router.push(`/clientes/${r.id}`);
    });
  }

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        {cliente ? (
          <Button variant="outline">
            <Pencil aria-hidden />
            Editar
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden />
            Novo cliente
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">{cliente ? "Editar cliente" : "Novo cliente"}</DialogTitle>
          <DialogDescription>Telefone é obrigatório para vender fiado.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            salvar();
          }}
        >
          {(
            [
              ["nome", "Nome", true, "text"],
              ["telefone", "Telefone com DDD", false, "tel"],
              ["email", "E-mail", false, "email"],
              ["cpf", "CPF", false, "text"],
            ] as const
          ).map(([campo, rotulo, obrigatorio, tipo]) => (
            <Campo key={campo} id={`cliente-${campo}`} rotulo={rotulo} obrigatorio={obrigatorio} erro={erro?.campo === campo ? erro.mensagem : undefined}>
              <Input
                id={`cliente-${campo}`}
                type={tipo}
                className="h-9"
                value={dados[campo]}
                onChange={(e) => setDados((d) => ({ ...d, [campo]: e.target.value }))}
              />
            </Campo>
          ))}
          <div className="flex items-center gap-2">
            <Checkbox
              id="cliente-aceita"
              checked={dados.aceita_email}
              disabled={!dados.email.trim()}
              onCheckedChange={(v) => setDados((d) => ({ ...d, aceita_email: v === true }))}
            />
            <Label htmlFor="cliente-aceita" className="font-normal">
              Aceita receber recibo por e-mail
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="cliente-aceita-whatsapp"
              checked={Boolean(dados.aceita_whatsapp) && Boolean(dados.telefone.replace(/\D/g, ""))}
              disabled={!dados.telefone.replace(/\D/g, "")}
              onCheckedChange={(v) => setDados((d) => ({ ...d, aceita_whatsapp: v === true }))}
            />
            <Label htmlFor="cliente-aceita-whatsapp" className="font-normal">
              Aceita receber recibo e avisos da loja pelo WhatsApp
            </Label>
          </div>
          <MensagemFormulario estado={erro && !erro.campo ? { erro: erro.mensagem } : undefined} />
          <Button type="submit" className="w-full" disabled={salvando}>
            Salvar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReceberFiado({ fiado, aberto: valorAberto, formas }: { fiado: string; aberto: number; formas: FormaPagamento[] }) {
  const [estado, acao] = useActionState(receberFiado, {} as EstadoFormulario);
  const dialogo = useDialogoComAcao(estado);
  const [forma, setForma] = useState(formas.find((f) => f.tipo === "dinheiro")?.id ?? formas[0]?.id ?? "");
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button size="sm">Receber</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Receber fiado</DialogTitle>
          <DialogDescription>Em aberto: {formatarMoeda(valorAberto)}. Pode receber uma parte. Entra no caixa aberto.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="fiado" value={fiado} />
          <input type="hidden" name="forma" value={forma} />
          <CampoTexto
            id="valor"
            rotulo="Valor recebido (R$)"
            obrigatorio
            inputMode="decimal"
            defaultValue={estado.valores?.valor ?? valorParaCampo(valorAberto)}
            erro={estado.campos?.valor}
          />
          <Campo id="forma-recebimento" rotulo="Como pagou" obrigatorio erro={estado.campos?.forma}>
            <Select value={forma} onValueChange={setForma}>
              <SelectTrigger id="forma-recebimento" className="h-9 w-full">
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
          <BotaoEnviar className="w-full">Registrar recebimento</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AjustarCredito({ cliente }: { cliente: string }) {
  const [estado, acao] = useActionState(ajustarCredito, {} as EstadoFormulario);
  const dialogo = useDialogoComAcao(estado);
  return (
    <Dialog {...dialogo}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Coins aria-hidden />
          Ajustar crédito
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading">Ajustar crédito</DialogTitle>
          <DialogDescription>Para corrigir um erro ou dar uma cortesia. Use valor negativo (ex.: -10) para tirar crédito.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="space-y-4" noValidate>
          <input type="hidden" name="cliente" value={cliente} />
          <CampoTexto id="valor" rotulo="Valor (R$)" obrigatorio inputMode="decimal" defaultValue={estado.valores?.valor} erro={estado.campos?.valor} />
          <Campo id="motivo-credito" rotulo="Motivo" obrigatorio erro={estado.campos?.motivo}>
            <Textarea id="motivo-credito" name="motivo" maxLength={300} defaultValue={estado.valores?.motivo} />
          </Campo>
          <MensagemFormulario estado={estado.erro ? estado : undefined} />
          <BotaoEnviar className="w-full">Salvar ajuste</BotaoEnviar>
        </form>
      </DialogContent>
    </Dialog>
  );
}
