import { Suspense } from "react";
import { EstadoCarregando } from "@/components/estados";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ReciboPublico } from "@/lib/recibos";
import { criarClienteServidor } from "@/lib/supabase/server";
import { ConfirmarSaida } from "./confirmar";

// Descadastro (M5): uma tela, sem login. Só confirma com o botão, para leitores automáticos
// de link (antivírus do e-mail) não descadastrarem o cliente sozinhos.
export default function PaginaSair({ params }: PageProps<"/r/[codigo]/sair">) {
  return (
    <div className="w-full max-w-md">
      <Suspense fallback={<EstadoCarregando linhas={2} />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ params }: { params: PageProps<"/r/[codigo]/sair">["params"] }) {
  const { codigo } = await params;
  const valido = /^[0-9a-f]{32}$/.test(codigo);
  const { data } = valido ? await (await criarClienteServidor()).rpc("recibo_publico", { p_codigo: codigo }) : { data: null };
  const r = data as unknown as ReciboPublico | null;

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-heading text-xl">{r ? `E-mails da ${r.loja.nome}` : "Link não encontrado"}</CardTitle>
        <CardDescription>
          {r
            ? "Confirme para não receber mais recibos nem outros e-mails desta loja. Você ainda pode pedir o recibo impresso ou pelo WhatsApp."
            : "O link pode ter vencido ou estar incompleto. Fale com a loja para sair da lista."}
        </CardDescription>
      </CardHeader>
      {r && (
        <CardContent>
          <ConfirmarSaida codigo={codigo} loja={r.loja.nome} />
        </CardContent>
      )}
    </Card>
  );
}
