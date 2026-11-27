import { CartaoCentral } from "@/components/cartao-central";
import { FormRedefinirSenha } from "../formularios";

// Chega aqui pelo link de recuperação, já com sessão (o proxy exige login).
export default function PaginaRedefinirSenha() {
  return (
    <CartaoCentral titulo="Criar nova senha">
      <FormRedefinirSenha />
    </CartaoCentral>
  );
}
