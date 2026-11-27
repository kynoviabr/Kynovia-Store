"use client";

import { useActionState } from "react";
import { Clock } from "lucide-react";
import { BotaoEnviar } from "@/components/formulario";
import { Badge } from "@/components/ui/badge";
import { formatarData, NOMES_PAPEL } from "@/lib/formatos";
import { aceitarPorId, type ResultadoConvite } from "@/app/convite/actions";
import { PedirNovo, ProblemaConvite } from "@/app/convite/mensagens";

type Convite = { id: string; loja_nome: string; papel: string; expira_em: string; estado: string };

export function ListaConvites({ convites }: { convites: Convite[] }) {
  return (
    <ul className="space-y-3">
      {convites.map((convite) => (
        <li key={convite.id} className="space-y-3 rounded-lg border p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-medium">{convite.loja_nome}</p>
              <p className="text-sm text-muted-foreground">Papel: {NOMES_PAPEL[convite.papel] ?? convite.papel}</p>
            </div>
            {convite.estado === "expirado" ? (
              <Badge variant="outline" className="gap-1 border-warning/40 bg-warning-bg text-warning">
                <Clock className="size-3" aria-hidden />
                Vencido em {formatarData(convite.expira_em)}
              </Badge>
            ) : (
              <Badge variant="outline">Vale até {formatarData(convite.expira_em)}</Badge>
            )}
          </div>
          {convite.estado === "expirado" ? <PedirNovo conviteId={convite.id} /> : <Aceitar conviteId={convite.id} />}
        </li>
      ))}
    </ul>
  );
}

function Aceitar({ conviteId }: { conviteId: string }) {
  const [resultado, acao] = useActionState(aceitarPorId, {} as ResultadoConvite);
  if (resultado.motivo) return <ProblemaConvite resultado={resultado} conviteId={conviteId} />;
  return (
    <form action={acao}>
      <input type="hidden" name="convite_id" value={conviteId} />
      <BotaoEnviar className="w-full">Aceitar convite</BotaoEnviar>
    </form>
  );
}
