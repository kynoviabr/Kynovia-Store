import { timingSafeEqual } from "node:crypto";
import { avisarGestores, pushConfigurado } from "@/lib/gestor-push";
import { criarClienteAdmin } from "@/lib/supabase/admin";

// Resumo do dia às 20 h (M13), chamado pelo agendamento da Vercel (Schedules, vercel.json).
// Protegido por CRON_SECRET: a Vercel manda "Authorization: Bearer <segredo>".

function autorizado(cabecalho: string | null) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || segredo.length < 16 || !cabecalho) return false;
  const a = Buffer.from(cabecalho);
  const b = Buffer.from(`Bearer ${segredo}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!autorizado(request.headers.get("authorization"))) return new Response("Não autorizado", { status: 401 });
  if (!pushConfigurado()) return Response.json({ enviado: 0, motivo: "sem_chaves" });
  const admin = criarClienteAdmin();
  if (!admin) return Response.json({ enviado: 0, motivo: "sem_chave_supabase" }, { status: 503 });

  const { data: lojas, error } = await admin.rpc("lojas_resumo_gestor");
  if (error) return Response.json({ erro: "Falha ao listar as lojas." }, { status: 500 });

  // Uma entrega repetida no mesmo dia não manda o resumo de novo.
  const inicioDia = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())}T00:00:00-03:00`);
  let enviadas = 0;
  for (const loja of (lojas ?? []) as unknown as string[]) {
    const { count } = await admin
      .from("gestor_avisos")
      .select("id", { count: "exact", head: true })
      .eq("loja_id", loja)
      .eq("tipo", "resumo")
      .gte("criado_em", inicioDia.toISOString());
    if (count) continue;
    await avisarGestores("resumo", loja);
    enviadas++;
  }
  return Response.json({ lojas: enviadas });
}
