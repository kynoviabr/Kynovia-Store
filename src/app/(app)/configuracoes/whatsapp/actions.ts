"use server";

import { refresh } from "next/cache";
import { cadastrarLoja, concluirConexao, iniciarConexao, lerCanal, lerModelos, MODELO_RECIBO, situacaoDoCanal } from "@/lib/aura";
import { mensagemDoErro } from "@/lib/erros";
import { exigirLoja } from "@/lib/sessao";
import { siteUrl } from "@/lib/supabase/env";
import { criarClienteServidor } from "@/lib/supabase/server";

// Configurações › WhatsApp (M19). Tudo pelo servidor: a chave da Aura nunca vai ao navegador,
// e o id da loja enviado à Aura vem da sessão.

// Começa a conexão: cadastra a loja na Aura e devolve o link da Meta. Só o dono.
export async function conectarWhatsapp(): Promise<{ url?: string; erro?: string }> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono conecta o WhatsApp da loja." };
  const supabase = await criarClienteServidor();
  const { data: loja } = await supabase.from("lojas").select("nome").eq("id", sessao.lojaId).maybeSingle();
  if (!loja) return { erro: "Loja não encontrada." };

  const cadastro = await cadastrarLoja(sessao.lojaId, loja.nome);
  if (cadastro.erro) return { erro: `${cadastro.erro.mensagem}. Tente de novo em instantes.` };
  const conexao = await iniciarConexao(sessao.lojaId, `${siteUrl}/configuracoes/whatsapp/retorno`);
  if (conexao.erro || !conexao.dados.authUrl) return { erro: `${conexao.erro?.mensagem ?? "A Aura não devolveu o link"}. Tente de novo em instantes.` };

  const { error } = await supabase.rpc("salvar_canal_whatsapp", { p_situacao: "conectando" });
  if (error) return { erro: mensagemDoErro(error) };
  return { url: conexao.dados.authUrl };
}

// Volta da página da Meta: conclui na Aura e guarda o número. Só o dono.
export async function concluirConexaoWhatsapp(conta?: string): Promise<{ numero?: string | null; erro?: string }> {
  const sessao = await exigirLoja();
  if (sessao.papel !== "dono") return { erro: "Só o dono conecta o WhatsApp da loja." };
  const id = conta && /^[\w-]{1,64}$/.test(conta) ? conta : undefined;
  const fim = await concluirConexao(sessao.lojaId, id);
  if (fim.erro) return { erro: `${fim.erro.mensagem}.` };

  const canal = await lerCanal(sessao.lojaId);
  const supabase = await criarClienteServidor();
  const situacao = canal.dados ? situacaoDoCanal(canal.dados.status) : "conectado";
  const numero = canal.dados?.phone_number ?? null;
  const { error } = await supabase.rpc("salvar_canal_whatsapp", { p_situacao: situacao, p_numero: numero ?? undefined });
  if (error) return { erro: mensagemDoErro(error) };
  if (situacao !== "conectado") return { erro: "A conexão não foi concluída. Tente conectar de novo." };
  return { numero };
}

// Liga ou desliga o recibo automático. Para ligar, o modelo do recibo precisa estar aprovado pela Meta.
export async function mudarReciboAutomatico(ligado: boolean): Promise<{ erro?: string }> {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") return { erro: "Só dono e gerente mudam o recibo automático." };
  if (ligado) {
    const modelos = await lerModelos(sessao.lojaId);
    if (modelos.erro) return { erro: `${modelos.erro.mensagem}. Tente de novo.` };
    const recibo = modelos.dados.find((m) => m.name === MODELO_RECIBO);
    if (recibo?.status.toUpperCase() !== "APPROVED") return { erro: "O modelo do recibo ainda não foi aprovado pela Meta." };
  }
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("definir_recibo_automatico", { p_ligado: ligado });
  if (error) return { erro: mensagemDoErro(error) };
  refresh();
  return {};
}
