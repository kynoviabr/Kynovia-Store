import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import { formatarMoeda } from "@/lib/formatos";
import { NOME_APP_GESTOR, destinoAviso, type TipoAvisoGestor } from "@/lib/gestor";

// Notificações do app do gestor (M13) por Web Push padrão, sempre no servidor.
// Variáveis: GESTOR_PUSH_PUBLIC_KEY, GESTOR_PUSH_PRIVATE_KEY e GESTOR_PUSH_CONTATO (mailto: ou https:).
// Sem elas, o app funciona e nada sai. O conteúdo passa pelo serviço do navegador (Apple, Google
// ou Mozilla), então leva só número, valor, primeiro nome de quem fez e nome da loja. Nada do cliente.

export const pushConfigurado = () =>
  Boolean(process.env.GESTOR_PUSH_PUBLIC_KEY && process.env.GESTOR_PUSH_PRIVATE_KEY && process.env.GESTOR_PUSH_CONTATO);

export const chavePublicaPush = () => process.env.GESTOR_PUSH_PUBLIC_KEY ?? null;

type Inscricao = { endpoint: string; p256dh: string; auth: string };
type Destinatario = Inscricao & { usuario_id: string; tenant_id: string; esconder_valores: boolean; varias_lojas: boolean };

type DadosAviso = {
  tipo: Exclude<TipoAvisoGestor, "teste">;
  ref: string;
  loja_id: string;
  loja: string;
  numero?: number;
  total?: number;
  vendas?: number;
  vendedor?: string | null;
  quem?: string | null;
  liberado_por?: string | null;
  percentual?: number;
  diferenca?: number | null;
  destinatarios: Destinatario[];
};

// "−R$ 10,00" com o sinal de menos tipográfico, como na especificação.
const moedaComSinal = (valor: number) => (valor < 0 ? `−${formatarMoeda(-valor)}` : formatarMoeda(valor));

// Texto do aviso. Com "esconder valores", sai sem nenhum valor em R$.
export function textoAviso(d: Omit<DadosAviso, "destinatarios">, esconder: boolean, variasLojas: boolean) {
  const partes: string[] = [];
  const numero = `nº ${d.numero ?? ""}`.trim();
  switch (d.tipo) {
    case "venda":
      if (esconder) partes.push(`Nova venda ${numero}`);
      else partes.push(`Venda ${numero}`, formatarMoeda(Number(d.total ?? 0)), ...(d.vendedor ? [d.vendedor] : []));
      break;
    case "cancelamento":
      partes.push(`Venda ${numero} cancelada${d.quem ? ` por ${d.quem}` : ""}`);
      if (!esconder) partes.push(formatarMoeda(Number(d.total ?? 0)));
      break;
    case "fechamento": {
      if (esconder) {
        partes.push(`Caixa fechado${d.quem ? ` por ${d.quem}` : ""}`);
        break;
      }
      const diferenca = Number(d.diferenca ?? 0);
      partes.push("Caixa fechado", formatarMoeda(Number(d.total ?? 0)), diferenca === 0 ? "sem diferença" : `diferença ${moedaComSinal(diferenca)}`);
      break;
    }
    case "desconto":
      partes.push(`Desconto de ${d.percentual ?? 0}% liberado na venda ${numero}${d.liberado_por ? ` por ${d.liberado_por}` : ""}`);
      break;
    case "resumo": {
      const vendas = Number(d.vendas ?? 0);
      const qtd = `${vendas} ${vendas === 1 ? "venda" : "vendas"}`;
      partes.push(esconder ? `Hoje: ${qtd}` : `Hoje: ${formatarMoeda(Number(d.total ?? 0))} em ${qtd}`);
      break;
    }
  }
  const texto = partes.join(" · ");
  return variasLojas ? `${d.loja} · ${texto}` : texto;
}

// Ícone do aviso com o logo da loja (rota pública do app).
const iconeDaLoja = (loja: string) => `/gestor/icone/192?loja=${encodeURIComponent(loja)}`;

let configurado = false;
function configurar() {
  if (configurado) return true;
  if (!pushConfigurado()) return false;
  setVapidDetails(process.env.GESTOR_PUSH_CONTATO!, process.env.GESTOR_PUSH_PUBLIC_KEY!, process.env.GESTOR_PUSH_PRIVATE_KEY!);
  configurado = true;
  return true;
}

type Resultado = { ok: boolean; vencida: boolean };

// Envia uma notificação para um aparelho. Nunca lança erro.
async function enviar(inscricao: Inscricao, corpo: { titulo: string; texto: string; url: string; tag: string; icone: string }): Promise<Resultado> {
  try {
    await sendNotification(
      { endpoint: inscricao.endpoint, keys: { p256dh: inscricao.p256dh, auth: inscricao.auth } },
      JSON.stringify(corpo),
      { TTL: 60 * 60 * 12, urgency: "high", timeout: 10_000 },
    );
    return { ok: true, vencida: false };
  } catch (erro) {
    const status = (erro as { statusCode?: number }).statusCode;
    // 404 e 410: o serviço do navegador não reconhece mais o aparelho.
    return { ok: false, vencida: status === 404 || status === 410 };
  }
}

// Monta e manda os avisos de um evento. Roda depois da resposta (after), então nunca atrasa o PDV.
export async function avisarGestores(tipo: DadosAviso["tipo"], ref: string) {
  if (!configurar()) return;
  const admin = criarClienteAdmin();
  if (!admin) return;
  try {
    const { data, error } = await admin.rpc("dados_aviso_gestor", { p_tipo: tipo, p_ref: ref });
    if (error || !data) return;
    const dados = data as unknown as DadosAviso;
    if (!dados.destinatarios?.length) return;

    const vencidas: string[] = [];
    const porPessoa = new Map<string, { usuario_id: string; tenant_id: string; texto: string; endpoints: string[] }>();
    const url = destinoAviso(tipo, ref);

    await Promise.all(
      dados.destinatarios.map(async (d) => {
        const texto = textoAviso(dados, d.esconder_valores, d.varias_lojas);
        const r = await enviar(d, { titulo: NOME_APP_GESTOR, texto, url, tag: `${tipo}-${ref}`, icone: iconeDaLoja(dados.loja_id) });
        if (r.vencida) vencidas.push(d.endpoint);
        // O histórico guarda o texto completo: ele só aparece dentro do app, com login.
        const completo = textoAviso(dados, false, d.varias_lojas);
        const p = porPessoa.get(d.usuario_id) ?? { usuario_id: d.usuario_id, tenant_id: d.tenant_id, texto: completo, endpoints: [] };
        if (r.ok) p.endpoints.push(d.endpoint);
        porPessoa.set(d.usuario_id, p);
      }),
    );

    await Promise.all(vencidas.map((endpoint) => admin.rpc("apagar_inscricao_gestor", { p_endpoint: endpoint })));
    const registros = [...porPessoa.values()]
      .filter((p) => p.endpoints.length > 0)
      .map((p) => ({ ...p, loja_id: dados.loja_id, tipo, ref }));
    if (registros.length) await admin.rpc("registrar_avisos_gestor", { p: registros as unknown as Json });
  } catch (erro) {
    console.error("Falha ao enviar avisos do gestor", erro);
  }
}

// Aviso de teste para os aparelhos da própria pessoa. Devolve quantos receberam.
export async function enviarAvisoTeste(inscricoes: Inscricao[], loja: { id: string; usuarioId: string; tenantId: string }) {
  if (!configurar()) return { enviados: 0, configurado: false };
  const texto = "Aviso de teste. Os avisos estão funcionando neste celular.";
  const vencidas: string[] = [];
  const ok: string[] = [];
  await Promise.all(
    inscricoes.map(async (i) => {
      const r = await enviar(i, { titulo: NOME_APP_GESTOR, texto, url: "/gestor/avisos", tag: `teste-${Date.now()}`, icone: iconeDaLoja(loja.id) });
      if (r.ok) ok.push(i.endpoint);
      if (r.vencida) vencidas.push(i.endpoint);
    }),
  );
  const admin = criarClienteAdmin();
  if (admin) {
    await Promise.all(vencidas.map((endpoint) => admin.rpc("apagar_inscricao_gestor", { p_endpoint: endpoint })));
    if (ok.length) {
      await admin.rpc("registrar_avisos_gestor", {
        p: [{ usuario_id: loja.usuarioId, tenant_id: loja.tenantId, loja_id: loja.id, tipo: "teste", ref: null, texto, endpoints: ok }] as unknown as Json,
      });
    }
  }
  return { enviados: ok.length, configurado: true };
}
