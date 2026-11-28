// Listas e regras do catálogo (M2), compartilhadas entre telas e importação.
// O banco valida tudo de novo; aqui é para o erro aparecer perto do campo.

export const TIPOS = {
  perfume: "Perfume",
  cosmetico: "Cosmético",
  corpo: "Cuidados com o corpo",
  acessorio: "Acessório",
  outro: "Outro",
} as const;

export const CONCENTRACOES = {
  parfum: "Parfum",
  edp: "Eau de Parfum",
  edt: "Eau de Toilette",
  edc: "Eau de Cologne",
  body_splash: "Body splash",
  outro: "Outra",
} as const;

export const GENEROS = {
  feminino: "Feminino",
  masculino: "Masculino",
  compartilhavel: "Compartilhável",
} as const;

export const UNIDADES = { ml: "ml", g: "g", un: "un" } as const;

export type Tipo = keyof typeof TIPOS;
export type Concentracao = keyof typeof CONCENTRACOES;
export type Genero = keyof typeof GENEROS;
export type Unidade = keyof typeof UNIDADES;

// Dígito verificador de EAN-8, UPC-A (12) e EAN-13. Mesma regra do banco.
export function eanValido(ean: string) {
  if (!/^\d+$/.test(ean) || ![8, 12, 13].includes(ean.length)) return false;
  let soma = 0;
  let peso = 3;
  for (let i = ean.length - 2; i >= 0; i--) {
    soma += Number(ean[i]) * peso;
    peso = 4 - peso;
  }
  return (10 - (soma % 10)) % 10 === Number(ean[ean.length - 1]);
}

// Lê "129,90", "1.299,90", "R$ 89,9" ou "129.90". Vazio ou inválido vira null.
export function lerNumero(valor: unknown): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? Math.round(valor * 100) / 100 : null;
  let s = String(valor ?? "").trim().replace(/^R\$\s*/, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s) * 100) / 100;
}

// Valor em reais para preencher campo de formulário: 129.9 -> "129,90".
export function numeroParaCampo(valor: number | null | undefined) {
  if (valor === null || valor === undefined) return "";
  return valor.toFixed(2).replace(".", ",");
}

export function volumeParaCampo(valor: number | null | undefined) {
  if (valor === null || valor === undefined) return "";
  return String(valor).replace(".", ",");
}

// Planilha: aceita o código ou o nome da lista, com ou sem acento.
function chave(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function mapaDe(lista: Record<string, string>, extras: Record<string, string> = {}) {
  const mapa: Record<string, string> = {};
  for (const [codigo, nome] of Object.entries(lista)) {
    mapa[chave(codigo)] = codigo;
    mapa[chave(nome)] = codigo;
  }
  for (const [apelido, codigo] of Object.entries(extras)) mapa[chave(apelido)] = codigo;
  return mapa;
}

const MAPA_TIPO = mapaDe(TIPOS, { corpo: "corpo", "cuidado com o corpo": "corpo", acessorios: "acessorio", cosmeticos: "cosmetico" });
const MAPA_CONCENTRACAO = mapaDe(CONCENTRACOES, {
  "eau de toilette": "edt",
  "eau de parfum": "edp",
  "eau de cologne": "edc",
  "body splash": "body_splash",
  extrait: "parfum",
  "extrait de parfum": "parfum",
  outro: "outro",
});
const MAPA_GENERO = mapaDe(GENEROS, { unissex: "compartilhavel", unisex: "compartilhavel", "compartilhavel": "compartilhavel" });

// Texto desconhecido segue como está, para o banco apontar o erro na linha.
export const normalizarTipo = (v: string) => (v.trim() ? (MAPA_TIPO[chave(v)] ?? v.trim()) : "");
export const normalizarConcentracao = (v: string) => (v.trim() ? (MAPA_CONCENTRACAO[chave(v)] ?? v.trim()) : "");
export const normalizarGenero = (v: string) => (v.trim() ? (MAPA_GENERO[chave(v)] ?? v.trim()) : "");

export const COLUNAS_PLANILHA = [
  "marca",
  "nome",
  "tipo",
  "concentracao",
  "genero",
  "volume",
  "unidade",
  "ean",
  "codigo",
  "preco_venda",
  "custo",
  "ativo",
] as const;

export type LinhaPlanilha = { linha: number } & Record<(typeof COLUNAS_PLANILHA)[number], string>;

export const LIMITE_LINHAS = 2000;
