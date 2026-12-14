"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { SYMPTOM_KEYS, SHARE_PERMISSIONS } from "@/lib/cycle/cycle";
import { friendlyError, type ActionResult } from "@/utils/errors";
import { todayISO } from "@/utils/format";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");
const optionalText = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`).optional().transform((v) => v || null);

async function today() {
  return todayISO();
}

const periodSchema = z
  .object({
    period_start: date,
    period_end: date.nullable(),
    perceived_regularity: z.enum(["regular", "irregular", "unsure"]).nullable(),
    notes: optionalText(2000),
  })
  .refine((p) => !p.period_end || p.period_end >= p.period_start, { message: "O fim não pode ser antes do início." })
  .refine((p) => !p.period_end || Date.parse(p.period_end) - Date.parse(p.period_start) <= 20 * 86_400_000, { message: "O período registrado pode ter no máximo 21 dias." });

export type PeriodInput = z.input<typeof periodSchema>;

function periodError(error: { code?: string }) {
  if (error.code === "23505") return "Já existe um registro com essa data de início.";
  return friendlyError(error);
}

export async function savePeriodAction(id: string | null, input: PeriodInput): Promise<ActionResult> {
  if (id && !z.uuid().safeParse(id).success) return { ok: false, error: "Registro inválido." };
  const parsed = periodSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const p = parsed.data;
  const t = await today();
  if (p.period_start > t || (p.period_end && p.period_end > t)) return { ok: false, error: "Não é possível registrar datas futuras." };

  const supabase = await createClient();
  // user_id vem de auth.uid() (default + RLS); o cliente nunca escolhe o dono.
  if (id) {
    const { data, error } = await supabase.from("menstrual_cycles").update(p).eq("id", id).select("id");
    if (error) return { ok: false, error: periodError(error) };
    if (!data?.length) return { ok: false, error: "Registro não encontrado." };
  } else {
    const { error } = await supabase.from("menstrual_cycles").insert(p);
    if (error) return { ok: false, error: periodError(error) };
  }
  refresh();
  return { ok: true };
}

export async function deletePeriodAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Registro inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("menstrual_cycles").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyError(error) };
  if (!data?.length) return { ok: false, error: "Registro não encontrado." };
  refresh();
  return { ok: true };
}

const symptomKey = z.enum(SYMPTOM_KEYS as [string, ...string[]]);
const logSchema = z
  .object({
    log_date: date,
    symptoms: z.partialRecord(symptomKey, z.union([z.literal(1), z.literal(2), z.literal(3)])),
    other_symptoms: optionalText(200),
    energy_level: z.number().int().min(1).max(5).nullable(),
    notes: optionalText(2000),
  })
  .refine((l) => Object.keys(l.symptoms).length > 0 || l.energy_level !== null || l.other_symptoms || l.notes, {
    message: "Preencha ao menos um sintoma, a disposição ou uma observação.",
  });

export type SymptomLogInput = z.input<typeof logSchema>;

/** Um registro por dia: salvar de novo na mesma data substitui o anterior. */
export async function saveSymptomLogAction(input: SymptomLogInput): Promise<ActionResult> {
  const parsed = logSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const l = parsed.data;
  if (l.log_date > (await today())) return { ok: false, error: "Não é possível registrar datas futuras." };
  if (l.symptoms.other === undefined && l.other_symptoms) l.symptoms.other = 1;
  const supabase = await createClient();
  const { error } = await supabase.from("cycle_symptom_logs").upsert(l, { onConflict: "user_id,log_date" });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

export async function deleteSymptomLogAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Registro inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("cycle_symptom_logs").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyError(error) };
  if (!data?.length) return { ok: false, error: "Registro não encontrado." };
  refresh();
  return { ok: true };
}

const permission = z.enum(["module_enabled", "allow_ai_usage", ...(Object.keys(SHARE_PERMISSIONS) as (keyof typeof SHARE_PERMISSIONS)[])]);

/** Cada alteração entra na auditoria de consentimento (trigger no banco). */
export async function setCyclePermissionAction(key: string, value: boolean): Promise<ActionResult> {
  const k = permission.safeParse(key);
  if (!k.success || typeof value !== "boolean") return { ok: false, error: "Permissão inválida." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sessão expirada. Entre novamente." };
  const { data, error } = await supabase
    .from("cycle_sharing_preferences")
    .update({ [k.data]: value } as Partial<Record<z.infer<typeof permission>, boolean>>)
    .eq("user_id", user.id)
    .select("user_id");
  if (error) return { ok: false, error: friendlyError(error) };
  if (!data?.length) return { ok: false, error: "Preferências não encontradas." };
  refresh();
  return { ok: true };
}

/** Revoga de uma vez todo compartilhamento com o par e o uso pela IA. */
export async function revokeAllCycleSharingAction(): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sessão expirada. Entre novamente." };
  const { error } = await supabase
    .from("cycle_sharing_preferences")
    .update({ share_estimated_phase: false, share_next_period_prediction: false, share_symptoms: false, share_energy_summary: false, allow_ai_usage: false })
    .eq("user_id", user.id);
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

export async function deleteAllCycleDataAction(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_cycle_data");
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true, message: "Todos os registros do ciclo foram excluídos." };
}
