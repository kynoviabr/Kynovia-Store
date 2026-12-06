// Formatos do produto: datas dd/MM/yyyy, horários 24 h, moeda em R$.
const fuso = "America/Sao_Paulo";

export function formatarData(valor: string | Date | null | undefined) {
  if (!valor) return "";
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: fuso }).format(
    new Date(valor),
  );
}

export function formatarDataHora(valor: string | Date | null | undefined) {
  if (!valor) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: fuso,
  }).format(new Date(valor));
}

export function formatarHora(valor: string | Date | null | undefined) {
  if (!valor) return "";
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: fuso }).format(new Date(valor));
}

export function formatarMoeda(valor: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}

export const somenteDigitos = (valor: FormDataEntryValue | null) => String(valor ?? "").replace(/\D/g, "");

export const NOMES_PAPEL: Record<string, string> = {
  dono: "Dono",
  gerente: "Gerente",
  caixa: "Caixa",
};
