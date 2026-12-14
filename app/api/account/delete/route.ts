import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Exclusão definitiva da própria conta. A identidade é verificada pela sessão
 * (nunca por um id enviado pelo cliente). Todos os dados do usuário são removidos
 * em cascata pelas chaves estrangeiras; o casal é dissolvido por trigger.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!z.object({ confirmation: z.literal("EXCLUIR") }).safeParse(body).success) {
    return NextResponse.json({ error: "Confirmação inválida." }, { status: 400 });
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ error: "Exclusão de conta indisponível: SUPABASE_SERVICE_ROLE_KEY não configurada no servidor." }, { status: 503 });
  }

  // Arquivos do usuário no Storage (as linhas do banco saem em cascata)
  for (const bucket of ["avatars", "meal-photos"]) {
    for (;;) {
      const { data: files } = await admin.storage.from(bucket).list(user.id, { limit: 1000 });
      if (!files?.length) break;
      await admin.storage.from(bucket).remove(files.map((f) => `${user.id}/${f.name}`));
      if (files.length < 1000) break;
    }
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("[account] delete failed", error.status);
    return NextResponse.json({ error: "Não foi possível excluir a conta." }, { status: 500 });
  }
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
