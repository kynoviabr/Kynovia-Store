import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "./database.types";
import { supabasePublishableKey, supabaseUrl } from "./env";

// Cliente do Supabase para Server Components, Server Actions e Route Handlers.
// Usa a sessão do usuário (cookies), então toda consulta passa pela RLS.
export async function criarClienteServidor() {
  // Marca a renderização como de requisição antes de o cliente ler o relógio (Cache Components).
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Em Server Components não dá para gravar cookies. O proxy renova a sessão.
        }
      },
    },
  });
}
