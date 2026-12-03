import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { supabaseUrl } from "./env";

// Cliente com a chave secreta, sem sessão de usuário. Só para o que chega de fora sem login
// e já foi autenticado de outro jeito (webhook com assinatura conferida). Ignora a RLS:
// use apenas funções do banco liberadas para service_role.
export function criarClienteAdmin() {
  const chave = process.env.SUPABASE_SECRET_KEY;
  if (!chave) return null;
  return createClient<Database>(supabaseUrl, chave, { auth: { persistSession: false, autoRefreshToken: false } });
}
