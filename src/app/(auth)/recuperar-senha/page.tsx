import Link from "next/link";
import { CartaoCentral } from "@/components/cartao-central";
import { FormRecuperarSenha } from "../formularios";

export default function PaginaRecuperarSenha() {
  return (
    <CartaoCentral titulo="Recuperar senha" descricao="Enviamos um link para você criar uma nova senha.">
      <div className="space-y-5">
        <FormRecuperarSenha />
        <p className="text-center text-sm">
          <Link href="/entrar" className="text-primary hover:underline">
            Voltar para o login
          </Link>
        </p>
      </div>
    </CartaoCentral>
  );
}
