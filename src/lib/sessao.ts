import "server-only";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";

export type Papel = "dono" | "gerente" | "caixa";

export type Sessao = {
  usuarioId: string;
  email: string;
  tenantId: string | null;
  lojaId: string | null;
  papel: Papel | null;
  adminKynovia: boolean;
};

// Camada de acesso à sessão. Lê as claims do token (colocadas pelo hook do M1).
// Serve para decidir rotas e telas; o banco confirma tudo de novo pela RLS.
export async function obterSessao(): Promise<Sessao | null> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  return {
    usuarioId: claims.sub,
    email: String(claims.email ?? ""),
    tenantId: (claims.tenant_id as string | undefined) ?? null,
    lojaId: (claims.loja_id as string | undefined) ?? null,
    papel: (claims.papel as Papel | undefined) ?? null,
    adminKynovia: claims.papel_plataforma === "admin_kynovia",
  };
}

export async function exigirSessao(): Promise<Sessao> {
  const sessao = await obterSessao();
  if (!sessao) redirect("/entrar");
  return sessao;
}

// Exige vínculo com uma loja. Sem vínculo, a pessoa aguarda convite.
export async function exigirLoja(): Promise<Sessao & { tenantId: string; lojaId: string; papel: Papel }> {
  const sessao = await exigirSessao();
  if (!sessao.tenantId || !sessao.lojaId || !sessao.papel) redirect("/aguardando-convite");
  return sessao as Sessao & { tenantId: string; lojaId: string; papel: Papel };
}
