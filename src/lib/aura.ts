import "server-only";

// Cliente da API da Aura IA (M19), sempre no servidor. A Aura cuida do número de WhatsApp,
// dos modelos aprovados pela Meta e das conversas; o Kynovia Store nunca fala com a Zernio.
// Variáveis: AURA_API_URL (…/functions/v1/api), AURA_API_KEY (aura_…). Sem as duas, nada sai.
// A loja é a empresa na Aura: o id da loja vai como id externo.

export const auraConfigurada = () => Boolean(process.env.AURA_API_URL && process.env.AURA_API_KEY);

// Modelo do recibo, criado pela Aura para os produtos de varejo (categoria utilidade).
export const MODELO_RECIBO = "loja_recibo";
export const TEXTO_MODELO_RECIBO = "Olá {{1}}, obrigado pela compra na {{2}}! Seu recibo está aqui: {{3}}";

export type ErroAura = { codigo: string; mensagem: string; status: number };
type Resposta<T> = { dados: T; erro?: undefined } | { dados?: undefined; erro: ErroAura };

// Nunca lança erro: devolve os dados ou o erro com uma frase simples.
async function chamar<T>(metodo: "GET" | "POST" | "PUT" | "PATCH", caminho: string, corpo?: unknown): Promise<Resposta<T>> {
  const base = process.env.AURA_API_URL?.replace(/\/+$/, "");
  const chave = process.env.AURA_API_KEY;
  if (!base || !chave) return { erro: { codigo: "nao_configurado", mensagem: "O WhatsApp automático ainda não está ligado", status: 503 } };
  try {
    const resposta = await fetch(`${base}${caminho}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const json = (await resposta.json().catch(() => ({}))) as { error?: { code?: string; message?: string } } & T;
    if (!resposta.ok) {
      return {
        erro: {
          codigo: json.error?.code ?? "erro_aura",
          mensagem: json.error?.message?.replace(/\.$/, "") ?? `A Aura respondeu com erro ${resposta.status}`,
          status: resposta.status,
        },
      };
    }
    return { dados: json };
  } catch (e) {
    const tempo = e instanceof Error && e.name === "TimeoutError";
    return { erro: { codigo: tempo ? "tempo_esgotado" : "sem_conexao", mensagem: tempo ? "A Aura demorou para responder" : "Sem conexão com a Aura", status: 0 } };
  }
}

const loja = (id: string) => `/v1/workspaces/${encodeURIComponent(id)}`;

export type CanalAura = { status: "not_started" | "pending" | "connected" | "disconnected"; phone_number?: string | null; display_name?: string | null };
export type ModeloAura = { name: string; language: string; status: string };

export function cadastrarLoja(lojaId: string, nome: string) {
  return chamar<{ workspace: unknown }>("PUT", loja(lojaId), { name: nome.slice(0, 120), timezone: "America/Sao_Paulo" });
}

export async function lerCanal(lojaId: string): Promise<Resposta<CanalAura>> {
  const r = await chamar<{ channel: CanalAura }>("GET", `${loja(lojaId)}/channel`);
  // Loja ainda não cadastrada na Aura: para a tela, é o mesmo que não conectada.
  if (r.erro?.codigo === "workspace_not_found") return { dados: { status: "not_started" } };
  return r.erro ? r : { dados: r.dados.channel };
}

export function iniciarConexao(lojaId: string, retorno: string) {
  return chamar<{ authUrl: string }>("POST", `${loja(lojaId)}/channel/connect`, { redirectUrl: retorno });
}

export function concluirConexao(lojaId: string, contaId?: string) {
  return chamar<{ ok: boolean }>("POST", `${loja(lojaId)}/channel/finish`, contaId ? { accountId: contaId } : {});
}

export async function lerModelos(lojaId: string): Promise<Resposta<ModeloAura[]>> {
  const r = await chamar<{ templates: ModeloAura[] }>("GET", `${loja(lojaId)}/templates?status=all`);
  return r.erro ? r : { dados: r.dados.templates ?? [] };
}

export function enviarModelo(
  lojaId: string,
  m: { telefone: string; modelo: string; texto: string; parametros: string[]; contato: { nome: string; clienteId: string } },
) {
  return chamar<{ message: { id: string; status: string } }>("POST", `${loja(lojaId)}/templates/send`, {
    phone: m.telefone,
    templateName: m.modelo,
    language: "pt_BR",
    params: m.parametros,
    templateBody: m.texto,
    contact: { name: m.contato.nome, externalType: "cliente", externalRef: m.contato.clienteId },
    sentBy: "Kynovia Store",
  });
}

// Diz à Aura quem é o contato no Kynovia Store.
export function ligarContato(contatoId: string, clienteId: string, nome: string) {
  return chamar<{ contact: unknown }>("PATCH", `/v1/contacts/${encodeURIComponent(contatoId)}`, {
    name: nome.slice(0, 120),
    externalType: "cliente",
    externalRef: clienteId,
  });
}

// Situação do canal na Aura no formato do banco.
export function situacaoDoCanal(status: CanalAura["status"]): "desligado" | "conectando" | "conectado" | "problema" {
  if (status === "connected") return "conectado";
  if (status === "pending") return "conectando";
  if (status === "disconnected") return "problema";
  return "desligado";
}
