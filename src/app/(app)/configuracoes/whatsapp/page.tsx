import { Suspense } from "react";
import { MessageCircle } from "lucide-react";
import { EstadoCarregando, EstadoErro, SemPermissao } from "@/components/estados";
import { Card, CardContent } from "@/components/ui/card";
import { auraConfigurada, lerCanal, lerModelos, MODELO_RECIBO, situacaoDoCanal } from "@/lib/aura";
import { exigirLoja } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { PainelWhatsapp, type SituacaoModelo } from "./painel";

// Configurações › WhatsApp (M19): número da loja conectado pela Aura e recibo automático.
// A situação vem da Aura a cada visita e fica guardada no banco para o PDV decidir sem chamar a Aura.
export default function PaginaWhatsapp() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl">WhatsApp da loja</h1>
        <p className="text-sm text-muted-foreground">O recibo chega no WhatsApp do cliente pelo número da loja, sem o caixa abrir o celular.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={3} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa")
    return <SemPermissao descricao="O WhatsApp da loja é de dono e gerente." link={{ href: "/inicio", texto: "Voltar para o início" }} />;

  if (!auraConfigurada()) {
    return (
      <Card className="shadow-card">
        <CardContent className="flex items-start gap-3">
          <MessageCircle className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="space-y-1">
            <p className="font-medium">O WhatsApp automático ainda não está disponível.</p>
            <p className="text-sm text-muted-foreground">Fale com a Kynovia. Enquanto isso, o botão “Enviar por WhatsApp” do recibo continua funcionando.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const supabase = await criarClienteServidor();
  const [{ data: salvo, error }, canal] = await Promise.all([
    supabase.from("whatsapp_lojas").select("situacao, numero, recibo_automatico").maybeSingle(),
    lerCanal(sessao.lojaId),
  ]);
  if (error) return <EstadoErro titulo="Não foi possível carregar o WhatsApp da loja." />;
  if (canal.erro) return <EstadoErro titulo="Não foi possível falar com a Aura." descricao={`${canal.erro.mensagem}. Tente de novo em instantes.`} />;

  const situacao = situacaoDoCanal(canal.dados.status);
  const numero = canal.dados.phone_number ?? salvo?.numero ?? null;
  // Guarda o que a Aura disse, para o PDV. O gerente não grava "conectando", que é do dono.
  if ((situacao !== (salvo?.situacao ?? "desligado") || numero !== (salvo?.numero ?? null)) && (situacao !== "conectando" || sessao.papel === "dono")) {
    await supabase.rpc("salvar_canal_whatsapp", { p_situacao: situacao, p_numero: numero ?? undefined });
  }

  let modelo: SituacaoModelo = null;
  if (situacao === "conectado") {
    const modelos = await lerModelos(sessao.lojaId);
    const recibo = modelos.dados?.find((m) => m.name === MODELO_RECIBO);
    const status = recibo?.status.toUpperCase();
    modelo = modelos.erro ? "erro" : !recibo ? "ausente" : status === "APPROVED" ? "aprovado" : status === "REJECTED" ? "recusado" : "analise";
  }

  return (
    <PainelWhatsapp
      situacao={situacao}
      numero={numero}
      reciboAutomatico={situacao === "conectado" && Boolean(salvo?.recibo_automatico)}
      modelo={modelo}
      dono={sessao.papel === "dono"}
    />
  );
}
