import { Suspense } from "react";
import { EstadoCarregando } from "@/components/estados";
import { ConcluirConexao } from "./concluir";

// Volta da página da Meta depois de confirmar o número (M19). Conclui a conexão na Aura e mostra o resultado.
export default function PaginaRetornoWhatsapp() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl">Conectar o WhatsApp da loja</h1>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={1} />}>
        <ConcluirConexao />
      </Suspense>
    </div>
  );
}
