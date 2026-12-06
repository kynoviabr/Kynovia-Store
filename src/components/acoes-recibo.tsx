"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { AlertCircle, Check, CheckCircle2, Copy, Info, Loader2, Mail, MessageCircle } from "lucide-react";
import { enviarReciboAutomatico, enviarReciboEmail, enviarReciboWhatsapp, registrarWhatsapp } from "@/app/(app)/recibos/actions";
import { Campo } from "@/components/formulario";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  lerCelular,
  linkWhatsapp,
  mensagemWhatsapp,
  textoEmail,
  textoWhatsapp,
  TITULO_RECIBO,
  type AlvoRecibo,
  type ResultadoEmail,
  type ResultadoWhatsapp,
} from "@/lib/recibos";

// Envio do recibo (M5): WhatsApp (abre a conversa pronta), e-mail e copiar o link.
// Na conclusão da venda, `automatico` manda o e-mail sozinho quando o cliente autorizou e,
// com o WhatsApp da loja conectado pela Aura (M19), também o recibo pelo WhatsApp.

type ClienteRecibo = { nome: string; telefone: string | null; email: string | null } | null | undefined;

export function AcoesRecibo({
  alvo,
  link,
  loja,
  cliente,
  automatico,
  emailPermitido = true,
}: {
  alvo: AlvoRecibo;
  link: string;
  loja: string;
  cliente?: ClienteRecibo;
  automatico?: boolean;
  emailPermitido?: boolean;
}) {
  const [email, setEmail] = useState<ResultadoEmail | "enviando" | null>(automatico ? "enviando" : null);
  const [destinoManual, setDestinoManual] = useState<string | undefined>();
  const [dialogo, setDialogo] = useState<"whatsapp" | "email" | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [whatsapp, setWhatsapp] = useState<ResultadoWhatsapp | "enviando" | null>(null);
  const pedido = useRef(false);

  // Automáticos: uma chamada só, mesmo com a tela montando duas vezes. O banco também garante.
  useEffect(() => {
    if (!automatico || pedido.current) return;
    pedido.current = true;
    enviarReciboAutomatico(alvo.venda)
      .then(setEmail)
      .catch(() => setEmail({ situacao: "falhou", motivo: "sem conexão" }));
    if (alvo.tipo === "venda") {
      enviarReciboWhatsapp(alvo.venda)
        .then(setWhatsapp)
        .catch(() => setWhatsapp({ situacao: "falhou", motivo: "sem conexão" }));
    }
  }, [automatico, alvo.venda, alvo.tipo]);

  function tentarWhatsapp() {
    setWhatsapp("enviando");
    enviarReciboWhatsapp(alvo.venda)
      .then(setWhatsapp)
      .catch(() => setWhatsapp({ situacao: "falhou", motivo: "sem conexão" }));
  }

  const celular = lerCelular(cliente?.telefone ?? "");

  function abrirWhatsapp(numero: string) {
    // Abre antes de qualquer espera, para o navegador não bloquear a janela.
    window.open(linkWhatsapp(numero, mensagemWhatsapp(alvo.tipo, loja, link, cliente?.nome)), "_blank", "noopener,noreferrer");
    void registrarWhatsapp(alvo).catch(() => undefined);
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }

  function tentarDeNovo() {
    setEmail("enviando");
    enviarReciboEmail(alvo, destinoManual)
      .then(setEmail)
      .catch(() => setEmail({ situacao: "falhou", motivo: "sem conexão" }));
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => (celular ? abrirWhatsapp(celular) : setDialogo("whatsapp"))}>
          <MessageCircle aria-hidden />
          Enviar por WhatsApp
        </Button>
        {emailPermitido && (
          <Button type="button" variant="outline" disabled={email === "enviando"} onClick={() => setDialogo("email")}>
            <Mail aria-hidden />
            Enviar por e-mail
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={copiar}>
          {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copiado ? "Link copiado" : "Copiar link"}
        </Button>
      </div>

      {email && (
        <EstadoEmail
          email={email}
          aoTentar={email !== "enviando" && email.situacao === "falhou" && !email.campo ? tentarDeNovo : undefined}
        />
      )}

      {whatsapp && <EstadoWhatsapp whatsapp={whatsapp} aoTentar={whatsapp !== "enviando" && whatsapp.situacao === "falhou" ? tentarWhatsapp : undefined} />}

      <DialogoWhatsapp
        aberto={dialogo === "whatsapp"}
        aoFechar={() => setDialogo(null)}
        titulo={TITULO_RECIBO[alvo.tipo]}
        aoEnviar={(numero) => {
          abrirWhatsapp(numero);
          setDialogo(null);
        }}
      />
      <DialogoEmail
        aberto={dialogo === "email"}
        aoFechar={() => setDialogo(null)}
        titulo={TITULO_RECIBO[alvo.tipo]}
        inicial={cliente?.email ?? ""}
        aoEnviar={async (destino) => {
          const r = await enviarReciboEmail(alvo, destino);
          if (r.campo) return r.motivo ?? "Confira o e-mail.";
          setDestinoManual(destino);
          setEmail(r);
          setDialogo(null);
          return null;
        }}
      />
    </div>
  );
}

// Some quando a loja não usa o automático (sem número conectado ou automático desligado).
function EstadoWhatsapp({ whatsapp, aoTentar }: { whatsapp: ResultadoWhatsapp | "enviando"; aoTentar?: () => void }) {
  if (whatsapp === "enviando") {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Enviando o recibo pelo WhatsApp…
      </p>
    );
  }
  const texto = textoWhatsapp(whatsapp);
  if (!texto) return null;
  const ok = whatsapp.situacao === "enviado" || whatsapp.situacao === "ja_enviado";
  const erro = whatsapp.situacao === "falhou";
  const Icone = ok ? CheckCircle2 : erro ? AlertCircle : Info;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className={ok ? "flex items-center gap-1.5 text-success" : erro ? "flex items-center gap-1.5 text-destructive" : "flex items-center gap-1.5 text-muted-foreground"}>
        <Icone className="size-4 shrink-0" aria-hidden />
        {texto}
      </span>
      {aoTentar && (
        <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={aoTentar}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

function EstadoEmail({ email, aoTentar }: { email: ResultadoEmail | "enviando"; aoTentar?: () => void }) {
  if (email === "enviando") {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Enviando o recibo por e-mail…
      </p>
    );
  }
  const ok = email.situacao === "enviado" || email.situacao === "ja_enviado";
  const erro = email.situacao === "falhou" || email.situacao === "limite";
  const Icone = ok ? CheckCircle2 : erro ? AlertCircle : Info;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className={ok ? "flex items-center gap-1.5 text-success" : erro ? "flex items-center gap-1.5 text-destructive" : "flex items-center gap-1.5 text-muted-foreground"}>
        <Icone className="size-4 shrink-0" aria-hidden />
        {textoEmail(email)}
      </span>
      {aoTentar && (
        <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={aoTentar}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

function DialogoWhatsapp({
  aberto,
  aoFechar,
  titulo,
  aoEnviar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  aoEnviar: (numero: string) => void;
}) {
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  function enviar(e: FormEvent) {
    e.preventDefault();
    const numero = lerCelular(valor);
    if (!numero) return setErro("Informe o celular com DDD, por exemplo (11) 98765-4321.");
    setErro(null);
    setValor("");
    aoEnviar(numero);
  }
  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-heading">{titulo} por WhatsApp</DialogTitle>
          <DialogDescription>O número serve só para abrir a conversa. Ele não fica gravado.</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} className="space-y-4" noValidate>
          <Campo id="celular-recibo" rotulo="Celular com DDD" obrigatorio erro={erro ?? undefined}>
            <Input
              id="celular-recibo"
              inputMode="tel"
              autoComplete="off"
              className="h-9"
              value={valor}
              onChange={(e) => setValor(e.target.value.slice(0, 20))}
              aria-invalid={Boolean(erro) || undefined}
              aria-describedby={erro ? "celular-recibo-erro" : undefined}
              autoFocus
            />
          </Campo>
          <Button type="submit" className="w-full">
            <MessageCircle aria-hidden />
            Abrir WhatsApp
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DialogoEmail({
  aberto,
  aoFechar,
  titulo,
  inicial,
  aoEnviar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  inicial: string;
  aoEnviar: (destino: string) => Promise<string | null>;
}) {
  const [valor, setValor] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  function enviar(e: FormEvent) {
    e.preventDefault();
    const destino = valor.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(destino)) return setErro("Informe um e-mail válido.");
    setErro(null);
    iniciar(async () => {
      try {
        setErro(await aoEnviar(destino));
      } catch {
        setErro("Sem conexão. Tente de novo.");
      }
    });
  }
  return (
    <Dialog
      open={aberto}
      onOpenChange={(a) => {
        if (a) return;
        setValor(inicial);
        setErro(null);
        aoFechar();
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-heading">{titulo} por e-mail</DialogTitle>
          <DialogDescription>Mandar para outro e-mail não muda o cadastro do cliente.</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} className="space-y-4" noValidate>
          <Campo id="email-recibo" rotulo="E-mail" obrigatorio erro={erro ?? undefined}>
            <Input
              id="email-recibo"
              type="email"
              inputMode="email"
              autoComplete="off"
              className="h-9"
              maxLength={254}
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              aria-invalid={Boolean(erro) || undefined}
              aria-describedby={erro ? "email-recibo-erro" : undefined}
              autoFocus
            />
          </Campo>
          <Button type="submit" className="w-full" disabled={enviando}>
            {enviando ? <Loader2 className="animate-spin" aria-hidden /> : <Mail aria-hidden />}
            {enviando ? "Enviando…" : "Enviar"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
