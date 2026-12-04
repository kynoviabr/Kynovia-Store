import { redirect } from "next/navigation";

// Mudou para Configurações (docs/modulos/m1-configuracoes.md).
export default function Pagina() {
  redirect("/configuracoes/vendedores");
}
