import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EstadoCarregando, SemPermissao } from "@/components/estados";
import { Button } from "@/components/ui/button";
import { exigirLoja } from "@/lib/sessao";
import { Importador } from "./importador";

export default function PaginaImportar() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/produtos">
          <ArrowLeft aria-hidden />
          Produtos
        </Link>
      </Button>
      <header>
        <h1 className="text-2xl">Importar planilha</h1>
        <p className="text-sm text-muted-foreground">Envie o arquivo, confira a prévia e confirme.</p>
      </header>
      <Suspense fallback={<EstadoCarregando linhas={2} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const sessao = await exigirLoja();
  if (sessao.papel === "caixa") {
    return <SemPermissao descricao="Só dono e gerente importam planilhas." link={{ href: "/produtos", texto: "Ver produtos" }} />;
  }
  return <Importador />;
}
