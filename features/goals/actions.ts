"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { GOAL_METRICS, type GoalMetric } from "@/lib/stats/goals";
import { friendlyError, type ActionResult } from "@/utils/errors";

const metric = z.enum(Object.keys(GOAL_METRICS) as [GoalMetric, ...GoalMetric[]]);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const goalSchema = z
  .object({
    title: z.string().trim().min(1, "Dê um nome à meta.").max(120),
    description: z.string().trim().max(1000).optional().transform((v) => v || null),
    scope: z.enum(["individual", "couple"]),
    metric,
    exercise_id: z.uuid().nullable(),
    target_value: z.number().positive("A meta precisa ser maior que zero.").max(1_000_000),
    unit: z.string().trim().max(20).optional().transform((v) => v || null),
    deadline: date.nullable(),
  })
  .refine((g) => g.scope === "individual" || GOAL_METRICS[g.metric].couple, { message: "Esta métrica não está disponível para metas do casal." })
  .refine((g) => g.metric !== "exercise_max_load" || g.exercise_id, { message: "Escolha o exercício." });

export type GoalInput = z.input<typeof goalSchema>;

export async function createGoalAction(input: GoalInput): Promise<ActionResult> {
  const parsed = goalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const g = parsed.data;
  const supabase = await createClient();
  // user_id e couple_id são definidos pelo banco (trigger) a partir da sessão.
  const { error } = await supabase.from("user_goals").insert({
    title: g.title,
    description: g.description,
    scope: g.scope,
    metric: g.metric,
    exercise_id: g.metric === "exercise_max_load" ? g.exercise_id : null,
    target_value: g.target_value,
    unit: g.metric === "custom" ? g.unit : null,
    deadline: g.deadline,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

export async function updateGoalAction(id: string, input: GoalInput): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Meta inválida." };
  const parsed = goalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const g = parsed.data;
  const supabase = await createClient();
  // escopo não muda após criada (o trigger também impede)
  const { data, error } = await supabase
    .from("user_goals")
    .update({
      title: g.title,
      description: g.description,
      metric: g.metric,
      exercise_id: g.metric === "exercise_max_load" ? g.exercise_id : null,
      target_value: g.target_value,
      unit: g.metric === "custom" ? g.unit : null,
      deadline: g.deadline,
    })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: friendlyError(error) };
  if (!data?.length) return { ok: false, error: "Você não pode editar esta meta." };
  refresh();
  return { ok: true };
}

export async function setGoalProgressAction(id: string, value: number): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success || !z.number().min(0).max(1_000_000).safeParse(value).success) {
    return { ok: false, error: "Valor inválido." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("user_goals").update({ manual_progress: value }).eq("id", id).eq("metric", "custom").select("id");
  if (error) return { ok: false, error: friendlyError(error) };
  if (!data?.length) return { ok: false, error: "Você não pode atualizar esta meta." };
  refresh();
  return { ok: true };
}

export async function setGoalStatusAction(id: string, status: "active" | "achieved" | "archived"): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success || !["active", "achieved", "archived"].includes(status)) return { ok: false, error: "Dados inválidos." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_goals")
    .update({ status, achieved_at: status === "achieved" ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: friendlyError(error) };
  if (!data?.length) return { ok: false, error: "Você não pode alterar esta meta." };
  refresh();
  return { ok: true };
}

export async function deleteGoalAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Meta inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("user_goals").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyError(error) };
  if (!data?.length) return { ok: false, error: "Você não pode excluir esta meta." };
  refresh();
  return { ok: true };
}
