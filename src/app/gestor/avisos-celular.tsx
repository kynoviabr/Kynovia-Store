"use client";

import { useEffect, useState, useTransition } from "react";
import { BellOff, BellRing, CheckCircle2, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NOME_CURTO_APP_GESTOR } from "@/lib/gestor";
import { enviarTeste, inscreverAparelho, removerAparelho } from "./actions";

// Liga e desliga os avisos neste celular. Só pede a permissão quando a pessoa toca no botão.

type Situacao = "verificando" | "sem_suporte" | "instalar" | "sem_chave" | "bloqueado" | "desligado" | "ligado";

export const appInstalado = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const ehIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

function nomeAparelho() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Mac/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "Navegador";
}

// A chave pública VAPID vem em base64url; o navegador quer os bytes.
function bytesDaChave(chave: string) {
  const base64 = (chave + "=".repeat((4 - (chave.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function registro() {
  return navigator.serviceWorker.register("/gestor-sw.js", { scope: "/gestor" }).then(() => navigator.serviceWorker.ready);
}

export function useAvisosCelular(chavePublica: string | null) {
  const [situacao, setSituacao] = useState<Situacao>("verificando");

  useEffect(() => {
    let ativo = true;
    (async () => {
      const suporte = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      let s: Situacao;
      if (!suporte) s = ehIphone() && !appInstalado() ? "instalar" : "sem_suporte";
      else if (!chavePublica) s = "sem_chave";
      else if (Notification.permission === "denied") s = "bloqueado";
      else {
        const r = await registro();
        const inscricao = await r.pushManager.getSubscription();
        s = inscricao && Notification.permission === "granted" ? "ligado" : "desligado";
        // Mantém o servidor em dia com a inscrição deste aparelho (ela pode ter sido apagada).
        if (s === "ligado" && inscricao) {
          const j = inscricao.toJSON();
          await inscreverAparelho({ endpoint: j.endpoint!, p256dh: j.keys!.p256dh, auth: j.keys!.auth }, nomeAparelho());
        }
      }
      if (ativo) setSituacao(s);
    })().catch(() => ativo && setSituacao("sem_suporte"));
    return () => {
      ativo = false;
    };
  }, [chavePublica]);

  async function ligar() {
    const permissao = await Notification.requestPermission();
    if (permissao !== "granted") {
      setSituacao(permissao === "denied" ? "bloqueado" : "desligado");
      return;
    }
    const r = await registro();
    const inscricao =
      (await r.pushManager.getSubscription()) ??
      (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDaChave(chavePublica!) }));
    const j = inscricao.toJSON();
    const res = await inscreverAparelho({ endpoint: j.endpoint!, p256dh: j.keys!.p256dh, auth: j.keys!.auth }, nomeAparelho());
    if (res.erro) {
      toast.error(res.erro);
      return;
    }
    setSituacao("ligado");
    toast.success("Avisos ligados neste celular.");
  }

  async function desligar() {
    const r = await registro();
    const inscricao = await r.pushManager.getSubscription();
    if (inscricao) {
      await removerAparelho(inscricao.endpoint);
      await inscricao.unsubscribe();
    }
    setSituacao("desligado");
    toast.success("Avisos desligados neste celular.");
  }

  return { situacao, ligar, desligar };
}

export function AvisosCelular({ chavePublica, compacto = false }: { chavePublica: string | null; compacto?: boolean }) {
  const { situacao, ligar, desligar } = useAvisosCelular(chavePublica);
  const [ocupado, iniciar] = useTransition();
  const executar = (f: () => Promise<void>) => iniciar(() => f().catch(() => { toast.error("Não foi possível mudar os avisos. Tente de novo."); }));

  if (situacao === "verificando") {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Verificando os avisos neste celular…
      </p>
    );
  }
  if (compacto && (situacao === "ligado" || situacao === "sem_suporte" || situacao === "sem_chave")) return null;

  return (
    <div className="space-y-3 text-sm" aria-live="polite">
      {situacao === "ligado" && (
        <p className="flex items-center gap-2 font-medium text-success">
          <CheckCircle2 className="size-4" aria-hidden />
          Avisos ligados neste celular.
        </p>
      )}
      {situacao === "desligado" && <p className="text-muted-foreground">Receba um aviso no celular a cada venda, mesmo com o app fechado.</p>}
      {situacao === "instalar" && (
        <p className="text-muted-foreground">No iPhone, os avisos só funcionam com o app instalado na Tela de Início (iOS 16.4 ou mais novo).</p>
      )}
      {situacao === "sem_suporte" && <p className="text-muted-foreground">Este navegador não recebe avisos. No iPhone, use o Safari; no Android, o Chrome.</p>}
      {situacao === "sem_chave" && <p className="text-muted-foreground">Os avisos ainda não estão ligados no servidor da Kynovia. As telas funcionam normalmente.</p>}
      {situacao === "bloqueado" && (
        <div role="alert" className="space-y-1 rounded-lg border border-warning/30 bg-warning-bg p-3 text-warning">
          <p className="flex items-center gap-2 font-medium">
            <BellOff className="size-4" aria-hidden />
            Os avisos estão bloqueados neste celular. Libere nas configurações do aparelho.
          </p>
          <p>iPhone: Ajustes → Notificações → {NOME_CURTO_APP_GESTOR} → Permitir Notificações.</p>
          <p>Android: toque e segure o ícone do app → Informações do app → Notificações → Permitir.</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {situacao === "desligado" && (
          <Button onClick={() => executar(ligar)} disabled={ocupado}>
            {ocupado ? <Loader2 className="animate-spin" aria-hidden /> : <BellRing aria-hidden />}
            Ligar avisos
          </Button>
        )}
        {situacao === "ligado" && !compacto && (
          <>
            <Button
              variant="outline"
              disabled={ocupado}
              onClick={() =>
                iniciar(async () => {
                  const r = await enviarTeste().catch(() => ({ erro: "Sem conexão. Tente de novo.", enviados: 0 }));
                  if (r.erro) toast.error(r.erro);
                  else toast.success("Aviso de teste enviado. Ele chega em alguns segundos.");
                })
              }
            >
              {ocupado ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
              Enviar aviso de teste
            </Button>
            <Button variant="ghost" disabled={ocupado} onClick={() => executar(desligar)}>
              Desligar neste celular
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
