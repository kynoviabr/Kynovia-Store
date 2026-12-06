"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, Clock, Loader2, MessageCircle, PlugZap, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { conectarWhatsapp, mudarReciboAutomatico } from "./actions";

export type SituacaoModelo = "aprovado" | "analise" | "recusado" | "ausente" | "erro" | null;

const MODELO: Record<Exclude<SituacaoModelo, null>, { texto: string; icone: typeof CheckCircle2; classe: string }> = {
  aprovado: { texto: "Modelo do recibo aprovado pela Meta.", icone: CheckCircle2, classe: "text-success" },
  analise: { texto: "Modelo do recibo em análise pela Meta. Leva até 24 h.", icone: Clock, classe: "text-muted-foreground" },
  recusado: { texto: "A Meta recusou o modelo do recibo. Fale com a Kynovia.", icone: XCircle, classe: "text-destructive" },
  ausente: { texto: "O modelo do recibo ainda não foi criado na Aura. Fale com a Kynovia.", icone: AlertCircle, classe: "text-muted-foreground" },
  erro: { texto: "Não foi possível ver o modelo do recibo agora.", icone: AlertCircle, classe: "text-destructive" },
};

// Situação do número e o recibo automático. Conectar é só do dono; ligar o automático, de dono e gerente.
export function PainelWhatsapp({
  situacao,
  numero,
  reciboAutomatico,
  modelo,
  dono,
}: {
  situacao: "desligado" | "conectando" | "conectado" | "problema";
  numero: string | null;
  reciboAutomatico: boolean;
  modelo: SituacaoModelo;
  dono: boolean;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [indo, iniciar] = useTransition();

  function conectar() {
    setErro(null);
    iniciar(async () => {
      const r = await conectarWhatsapp().catch(() => ({ erro: "Sem conexão. Tente de novo.", url: undefined }));
      if (r.url) window.location.assign(r.url);
      else setErro(r.erro ?? "Não foi possível começar a conexão.");
    });
  }

  if (situacao !== "conectado") {
    const textos = {
      desligado: { titulo: "WhatsApp não conectado", descricao: "Conecte o número de WhatsApp da loja. Você entra na página da Meta, confirma o número e volta para cá.", botao: "Conectar o WhatsApp da loja" },
      conectando: { titulo: "Conexão não concluída", descricao: "A conexão começou, mas não terminou na página da Meta.", botao: "Tentar de novo" },
      problema: { titulo: "O número da loja está desconectado", descricao: "Os recibos automáticos param até o número ser conectado de novo. O envio pelo botão continua.", botao: "Conectar de novo" },
    }[situacao];
    return (
      <Card className="shadow-card">
        <CardContent className="space-y-4">
          <div className="flex items-start gap-3">
            <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${situacao === "problema" ? "bg-danger-bg text-destructive" : "bg-subtle text-muted-foreground"}`}>
              {situacao === "problema" ? <AlertCircle className="size-[18px]" aria-hidden /> : <MessageCircle className="size-[18px]" strokeWidth={1.75} aria-hidden />}
            </span>
            <div className="space-y-1">
              <p className="font-medium">{textos.titulo}</p>
              <p className="text-sm text-muted-foreground">{textos.descricao}</p>
            </div>
          </div>
          {dono ? (
            <div className="space-y-2">
              <Button type="button" onClick={conectar} disabled={indo}>
                {indo ? <Loader2 className="animate-spin" aria-hidden /> : <PlugZap aria-hidden />}
                {indo ? "Abrindo a página da Meta…" : textos.botao}
              </Button>
              {erro && (
                <p role="alert" className="flex items-center gap-1.5 text-sm text-destructive">
                  <AlertCircle className="size-4 shrink-0" aria-hidden />
                  {erro}
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Peça ao dono da loja para conectar.</p>
          )}
        </CardContent>
      </Card>
    );
  }

  const m = modelo ? MODELO[modelo] : null;
  return (
    <Card className="shadow-card">
      <CardContent className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success-bg text-success">
            <CheckCircle2 className="size-[18px]" aria-hidden />
          </span>
          <div className="space-y-1">
            <p className="font-medium">Conectado</p>
            <p className="text-sm text-muted-foreground">{numero ? `Número da loja: ${numero}` : "Número da loja conectado pela Aura."}</p>
          </div>
        </div>
        {m && (
          <p className={`flex items-center gap-1.5 text-sm ${m.classe}`}>
            <m.icone className="size-4 shrink-0" aria-hidden />
            {m.texto}
          </p>
        )}
        <ReciboAutomatico inicial={reciboAutomatico} liberado={modelo === "aprovado"} />
        <p className="text-xs text-muted-foreground">Para trocar ou desconectar o número, fale com a Kynovia.</p>
      </CardContent>
    </Card>
  );
}

function ReciboAutomatico({ inicial, liberado }: { inicial: boolean; liberado: boolean }) {
  const [ligado, setLigado] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();

  function mudar(novo: boolean) {
    setErro(null);
    setLigado(novo);
    iniciar(async () => {
      const r = await mudarReciboAutomatico(novo).catch(() => ({ erro: "Sem conexão. Tente de novo." }));
      if (r.erro) {
        setLigado(!novo);
        setErro(r.erro);
      }
    });
  }

  return (
    <div className="space-y-1.5 rounded-lg border p-3">
      <div className="flex items-start gap-3">
        <Checkbox id="recibo-automatico" className="mt-0.5" checked={ligado} disabled={salvando || (!liberado && !ligado)} onCheckedChange={(v) => mudar(v === true)} />
        <div className="space-y-0.5">
          <Label htmlFor="recibo-automatico" className="flex items-center gap-2">
            Enviar recibo automático
            {salvando && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="Salvando" />}
          </Label>
          <p className="text-sm text-muted-foreground">
            Ao concluir a venda, o recibo sai sozinho para o cliente que aceitou receber pelo WhatsApp. Teste antes com o seu próprio número.
          </p>
        </div>
      </div>
      {erro && (
        <p role="alert" className="flex items-center gap-1.5 pl-7 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" aria-hidden />
          {erro}
        </p>
      )}
    </div>
  );
}
