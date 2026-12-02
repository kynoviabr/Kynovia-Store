// Listas e textos do estoque (M3). Os códigos são os mesmos do banco.

export const TIPOS_MOVIMENTO: Record<string, string> = {
  entrada: "Entrada",
  cancelamento_entrada: "Entrada cancelada",
  contagem_inicial: "Contagem inicial",
  ajuste: "Ajuste",
  perda: "Perda",
  transferencia: "Transferência",
  venda: "Venda",
  devolucao: "Devolução",
};

export const MOTIVOS_PERDA = {
  estragou: "Estragou",
  quebrou: "Quebrou",
  venceu: "Venceu",
  extraviou: "Extraviou",
  outro: "Outro",
} as const;

export const SITUACOES_ESTOQUE = {
  todos: "Todos",
  com_saldo: "Com saldo",
  sem_saldo: "Sem saldo",
  abaixo_minimo: "Abaixo do mínimo",
  negativo: "Negativo",
} as const;

export type Local = { id: string; nome: string; vende: boolean; padrao: boolean; ativo: boolean };

// Variação achada pelo leitor ou pela busca por nome.
export type VariacaoEncontrada = {
  id: string;
  produto: string;
  marca: string | null;
  variacao: string;
  ean: string | null;
  codigo: string;
  custo: number | null;
  saldo: number;
  exato: boolean;
};

export const descreverVariacao = (v: { produto: string; marca: string | null; variacao: string }) =>
  [v.marca, v.produto, v.variacao].filter(Boolean).join(" · ");

// Inteiro sem sinal, de até 6 dígitos (o banco recusa o resto).
export const inteiroValido = (texto: string) => /^\s*\d{1,6}\s*$/.test(texto);
