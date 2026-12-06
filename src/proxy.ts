import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Rotas abertas sem login. /r é o recibo digital (M5); /api/resend e /api/aura recebem webhooks assinados.
// Do app do gestor (M13), só o manifesto, os ícones e o service worker, que o celular busca sem sessão;
// /api/gestor é o agendamento do resumo do dia, protegido por segredo.
const ROTAS_PUBLICAS = [
  "/entrar",
  "/criar-conta",
  "/recuperar-senha",
  "/auth",
  "/r",
  "/api/resend",
  "/api/aura",
  "/api/gestor",
  "/gestor/manifest.webmanifest",
  "/gestor/icone",
  "/gestor-sw.js",
];

// Renova a sessão do Supabase a cada requisição e manda para o login quem não
// está autenticado. É só uma checagem otimista: a regra de verdade está na RLS.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers ?? {}).forEach(([chave, valor]) => response.headers.set(chave, valor));
        },
      },
    },
  );

  // getClaims valida o token e renova a sessão quando preciso.
  const { data } = await supabase.auth.getClaims();
  const logado = Boolean(data?.claims?.sub);
  const caminho = request.nextUrl.pathname;
  const publica = ROTAS_PUBLICAS.some((rota) => caminho === rota || caminho.startsWith(`${rota}/`));

  if (!logado && !publica) {
    const url = request.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = "";
    if (caminho !== "/") url.searchParams.set("proximo", caminho + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
