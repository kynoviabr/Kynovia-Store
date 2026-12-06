import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { EstadoCarregando, EstadoErro } from "@/components/estados";
import type { PreferenciasGestor } from "@/lib/gestor";
import { chavePublicaPush } from "@/lib/gestor-push";
import { criarClienteServidor } from "@/lib/supabase/server";
import { AvisosCelular } from "../avisos-celular";
import { Cartao, Secao } from "../componentes";
import { FormPreferencias } from "./preferencias";

export const metadata = { title: "Preferências de aviso" };

// Preferências de aviso (M13): por pessoa e por loja. Ligar no celular é por aparelho.
export default function PaginaPreferencias() {
  return (
    <div className="space-y-5">
      <Link href="/gestor/resumo" className="inline-flex items-center gap-1 text-sm font-medium text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        Resumo
      </Link>
      <h1 className="text-xl">Preferências de aviso</h1>
      <Secao titulo="Neste celular">
        <Cartao>
          <AvisosCelular chavePublica={chavePublicaPush()} />
        </Cartao>
      </Secao>
      <Suspense fallback={<EstadoCarregando linhas={5} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("preferencias_gestor");
  if (error || !data) return <EstadoErro titulo="Não foi possível carregar as preferências." />;
  return <FormPreferencias inicial={data as unknown as PreferenciasGestor} />;
}
