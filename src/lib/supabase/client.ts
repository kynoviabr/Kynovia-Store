import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { supabasePublishableKey, supabaseUrl } from "./env";

// Cliente do navegador. Só com a chave publishable; a RLS protege os dados.
export function criarClienteNavegador() {
  return createBrowserClient<Database>(supabaseUrl, supabasePublishableKey);
}
