"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { MEAL_TYPES, normalizeMealAnalysis } from "@/lib/ai/meal";
import { AIUnavailableError, AIUserFacingError, getAIProvider } from "@/lib/ai/provider";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, type ServerSupabase } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/utils/errors";

const MAX_ANALYSES_PER_HOUR = 20;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const mealTypes = Object.keys(MEAL_TYPES) as [keyof typeof MEAL_TYPES, ...(keyof typeof MEAL_TYPES)[]];
const PHOTO_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

const createSchema = z.object({
  photoPath: z.string().regex(PHOTO_PATH, "Foto inválida."),
  mealType: z.enum(mealTypes),
  note: z.string().trim().max(500, "Observação muito longa (máx. 500 caracteres).").nullable(),
  visibility: z.enum(["couple", "private"]),
});

const updateSchema = z.object({
  mealType: z.enum(mealTypes).optional(),
  note: z.string().trim().max(500).nullable().optional(),
  visibility: z.enum(["couple", "private"]).optional(),
});

/**
 * Analisa a foto com a IA e grava o resultado. A foto é lida com a sessão do
 * próprio usuário (RLS do Storage); o resultado é gravado pelo servidor, já que
 * o cliente não tem permissão sobre as colunas da análise.
 */
async function analyze(supabase: ServerSupabase, userId: string, mealId: string): Promise<ActionResult> {
  const { data: meal } = await supabase.from("meals").select("id, user_id, photo_path, meal_type, note")
    .eq("id", mealId).eq("user_id", userId).maybeSingle();
  if (!meal) return { ok: false, error: "Refeição não encontrada." };

  let provider;
  try {
    provider = await getAIProvider();
  } catch (e) {
    return { ok: false, error: e instanceof AIUnavailableError ? e.message : "Análise por IA indisponível." };
  }

  const { count } = await supabase.from("meals").select("id", { count: "exact", head: true })
    .eq("user_id", userId).gte("analyzed_at", new Date(Date.now() - 3600_000).toISOString());
  if ((count ?? 0) >= MAX_ANALYSES_PER_HOUR) return { ok: false, error: "Limite de análises por hora atingido. Tente mais tarde." };

  const { data: blob, error: dlErr } = await supabase.storage.from("meal-photos").download(meal.photo_path);
  if (dlErr || !blob) return { ok: false, error: "Não foi possível ler a foto." };
  if (blob.size > MAX_PHOTO_BYTES) return { ok: false, error: "Foto muito grande." };
  const ext = meal.photo_path.split(".").pop();
  const mediaType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";

  const server = createAdminClient();
  let result;
  try {
    result = await provider.analyzeMeal({
      imageBase64: Buffer.from(await blob.arrayBuffer()).toString("base64"),
      mediaType,
      mealType: MEAL_TYPES[meal.meal_type as keyof typeof MEAL_TYPES],
      note: meal.note,
    });
  } catch (e) {
    const status = typeof e === "object" && e && "status" in e ? (e as { status?: unknown }).status : undefined;
    console.error("[meals] falha na análise:", e instanceof Error ? e.name : "erro", status ?? "");
    await server.from("meals").update({ ai_status: "failed" }).eq("id", meal.id).eq("user_id", userId);
    const known = e instanceof AIUnavailableError || e instanceof AIUserFacingError;
    return { ok: false, error: known ? e.message : "Não foi possível analisar a foto. Tente de novo." };
  }

  if (!result) {
    await server.from("meals").update({ ai_status: "failed" }).eq("id", meal.id).eq("user_id", userId);
    return { ok: false, error: "A IA não conseguiu analisar essa foto. A refeição ficou salva sem análise." };
  }

  const { error } = await server.from("meals")
    .update({ ...normalizeMealAnalysis(result), ai_status: "done", ai_model: provider.model, analyzed_at: new Date().toISOString() })
    .eq("id", meal.id).eq("user_id", userId);
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true };
}

/** A refeição é salva mesmo se a análise falhar; `analysisError` explica o motivo. */
export async function createMealAction(input: z.input<typeof createSchema>): Promise<ActionResult<{ id: string; analysisError: string | null }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sessão expirada. Entre novamente." };
  // A foto precisa estar na pasta do próprio usuário (a RLS também verifica)
  if (!parsed.data.photoPath.startsWith(`${auth.user.id}/`)) return { ok: false, error: "Foto inválida." };

  const { data: meal, error } = await supabase.from("meals").insert({
    photo_path: parsed.data.photoPath,
    meal_type: parsed.data.mealType,
    note: parsed.data.note || null,
    visibility: parsed.data.visibility,
  }).select("id").single();
  if (error) return { ok: false, error: friendlyError(error) };

  const res = await analyze(supabase, auth.user.id, meal.id);
  refresh();
  return { ok: true, data: { id: meal.id, analysisError: res.ok ? null : res.error } };
}

export async function analyzeMealAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Refeição inválida." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sessão expirada. Entre novamente." };
  const res = await analyze(supabase, auth.user.id, id);
  refresh();
  return res.ok ? { ok: true, message: "Análise concluída." } : res;
}

export async function updateMealAction(id: string, input: z.input<typeof updateSchema>): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Refeição inválida." };
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Dados inválidos." };
  const supabase = await createClient();
  const patch = {
    ...(parsed.data.mealType ? { meal_type: parsed.data.mealType } : {}),
    ...(parsed.data.note !== undefined ? { note: parsed.data.note || null } : {}),
    ...(parsed.data.visibility ? { visibility: parsed.data.visibility } : {}),
  };
  const { data, error } = await supabase.from("meals").update(patch).eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyError(error) };
  if (!data?.length) return { ok: false, error: "Refeição não encontrada." };
  refresh();
  return { ok: true };
}

export async function deleteMealAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Refeição inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("meals").delete().eq("id", id).select("photo_path");
  if (error) return { ok: false, error: friendlyError(error) };
  if (!data?.length) return { ok: false, error: "Refeição não encontrada." };
  await supabase.storage.from("meal-photos").remove(data.map((m) => m.photo_path));
  refresh();
  return { ok: true, message: "Refeição apagada." };
}
