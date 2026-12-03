import "server-only";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { formatarTelefone, numeroVenda, TITULO_RECIBO, type ReciboPublico } from "@/lib/recibos";

// Corpo do e-mail do recibo (M5). E-mail não lê as variáveis de cor do app, então as
// cores ficam escritas aqui, em tons neutros, só neste arquivo.
const COR = { texto: "#1f2937", suave: "#6b7280", linha: "#e5e7eb", botao: "#111827", fundo: "#ffffff" };

const esc = (s: string | number | null | undefined) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function montarEmailRecibo(dados: ReciboPublico, link: string, linkSair: string) {
  const loja = dados.loja.nome;
  const numero = numeroVenda(dados.numero);
  const assunto =
    dados.tipo === "devolucao"
      ? `Comprovante de devolução da ${loja} — venda ${numero}`
      : dados.tipo === "troca"
        ? `Recibo de troca da ${loja} — venda ${numero}`
        : `Seu recibo da ${loja} — venda ${numero}`;
  const ola = dados.cliente ? `Olá, ${dados.cliente}!` : "Olá!";

  // Linhas do resumo: [descrição, valor].
  const linhas: [string, string][] = [];
  if (dados.tipo === "devolucao" && dados.devolucao) {
    for (const i of dados.devolucao.itens) linhas.push([`${i.quantidade} × ${i.descricao}`, formatarMoeda(Number(i.valor))]);
    linhas.push(["Total devolvido", formatarMoeda(Number(dados.devolucao.valor_total))]);
  } else if (dados.tipo === "troca") {
    for (const i of dados.itens ?? []) linhas.push([`${i.quantidade} × ${i.descricao}`, ""]);
  } else {
    for (const i of dados.itens ?? []) linhas.push([`${i.quantidade} × ${i.descricao}`, formatarMoeda(Number(i.total))]);
    linhas.push(["Total", formatarMoeda(Number(dados.total))]);
    for (const p of dados.pagamentos ?? []) linhas.push([`${p.nome}${p.parcelas > 1 ? ` em ${p.parcelas}x` : ""}`, formatarMoeda(Number(p.valor))]);
  }

  const abertura =
    dados.tipo === "devolucao"
      ? `Aqui está o comprovante da sua devolução na ${loja}.`
      : dados.tipo === "troca"
        ? `Aqui está o recibo de troca da ${loja}.`
        : `Obrigado pela compra na ${loja}. Aqui está o resumo:`;
  const prazo =
    dados.tipo !== "devolucao" && dados.loja.prazo_troca > 0
      ? `Trocas em até ${dados.loja.prazo_troca} dias a partir da compra, com este recibo.`
      : null;
  const contato = [formatarTelefone(dados.loja.telefone), dados.loja.email, dados.loja.endereco].filter(Boolean).join(" · ");

  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;padding:24px;background:${COR.fundo};font-family:Arial,Helvetica,sans-serif;color:${COR.texto}">
<div style="max-width:520px;margin:0 auto">
<p style="font-size:18px;font-weight:bold;margin:0 0 4px">${esc(loja)}</p>
<p style="font-size:13px;color:${COR.suave};margin:0 0 20px">${esc(TITULO_RECIBO[dados.tipo])} · venda ${esc(numero)} · ${esc(formatarDataHora(dados.criada_em))}</p>
<p style="font-size:15px;margin:0 0 8px">${esc(ola)}</p>
<p style="font-size:15px;margin:0 0 16px">${esc(abertura)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px">
${linhas
  .map(
    ([d, v]) =>
      `<tr><td style="padding:6px 0;border-bottom:1px solid ${COR.linha}">${esc(d)}</td><td style="padding:6px 0;border-bottom:1px solid ${COR.linha};text-align:right;white-space:nowrap">${esc(v)}</td></tr>`,
  )
  .join("\n")}
</table>
<p style="margin:24px 0"><a href="${esc(link)}" style="display:inline-block;background:${COR.botao};color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-size:15px">Ver recibo</a></p>
${prazo ? `<p style="font-size:13px;color:${COR.suave};margin:0 0 8px">${esc(prazo)}</p>` : ""}
${contato ? `<p style="font-size:13px;color:${COR.suave};margin:0 0 8px">${esc(contato)}</p>` : ""}
<p style="font-size:12px;color:${COR.suave};margin:24px 0 4px">Não é documento fiscal.</p>
<p style="font-size:12px;color:${COR.suave};margin:0"><a href="${esc(linkSair)}" style="color:${COR.suave}">Não quero mais receber e-mails da ${esc(loja)}</a></p>
</div></body></html>`;

  const texto = [
    `${loja}`,
    `${TITULO_RECIBO[dados.tipo]} · venda ${numero} · ${formatarDataHora(dados.criada_em)}`,
    "",
    ola,
    abertura,
    "",
    ...linhas.map(([d, v]) => (v ? `${d}: ${v}` : d)),
    "",
    `Ver recibo: ${link}`,
    prazo ?? "",
    contato,
    "",
    "Não é documento fiscal.",
    `Não quero mais receber e-mails da ${loja}: ${linkSair}`,
  ]
    .filter((l, n, a) => !(l === "" && a[n - 1] === ""))
    .join("\n");

  return { assunto, html, texto };
}
