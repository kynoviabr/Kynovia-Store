// Mensagens do banco (raise exception) já vêm em português para o usuário.
// Erros técnicos (coluna, sintaxe, violação) viram uma mensagem genérica.
export function mensagemDoErro(error: { message: string } | null | undefined) {
  return error?.message && !/violates|syntax|column|relation|permission denied|function/.test(error.message)
    ? error.message
    : "Não foi possível concluir. Tente de novo.";
}
