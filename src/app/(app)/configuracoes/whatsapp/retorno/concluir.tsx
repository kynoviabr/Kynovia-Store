"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { concluirConexaoWhatsapp } from "../actions";

type Estado = { fase: "concluindo" } | { fase: "pronto"; numero: string | null } | { fase: "erro"; mensagem: string };

// O id da conta pode vir com nomes diferentes no retorno; sem ele, a Aura usa o número recém-conectado.
export function ConcluirConexao() {
  const busca = useSearchParams();
  const conta = busca.get("accountId") ?? busca.get("account_id") ?? busca.get("accountid") ?? undefined;
  const [estado, setEstado] = useState<Estado>({ fase: "concluindo" });
  const pedido = useRef(false);

  useEffect(() => {
    if (pedido.current) return;
    pedido.current = true;
    concluirConexaoWhatsapp(conta)
      .then((r) => setEstado(r.erro ? { fase: "erro", mensagem: r.erro } : { fase: "pronto", numero: r.numero ?? null }))
      .catch(() => setEstado({ fase: "erro", mensagem: "Sem conexão. Tente de novo." }));
  }, [conta]);

  return (
    <Card className="shadow-card">
      <CardContent className="space-y-4" aria-live="polite">
        {estado.fase === "concluindo" && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Concluindo a conexão do número…
          </p>
        )}
        {estado.fase === "pronto" && (
          <>
            <p className="flex items-center gap-2 font-medium text-success">
              <CheckCircle2 className="size-5" aria-hidden />
              WhatsApp conectado{estado.numero ? `: ${estado.numero}` : "."}
            </p>
            <p className="text-sm text-muted-foreground">
              A Meta revisa o modelo do recibo em até 24 h. Depois disso, ligue o recibo automático na tela do WhatsApp.
            </p>
            <Button asChild>
              <Link href="/configuracoes/whatsapp">Ir para o WhatsApp da loja</Link>
            </Button>
          </>
        )}
        {estado.fase === "erro" && (
          <>
            <p role="alert" className="flex items-center gap-2 font-medium text-destructive">
              <AlertCircle className="size-5" aria-hidden />
              Não foi possível concluir a conexão.
            </p>
            <p className="text-sm text-muted-foreground">{estado.mensagem}</p>
            <Button asChild variant="outline">
              <Link href="/configuracoes/whatsapp">Voltar e tentar de novo</Link>
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
