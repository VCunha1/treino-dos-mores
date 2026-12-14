import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer, type Viewer } from "./viewer";
import type { Database } from "@/types/database";

export type PlanRow = Database["public"]["Tables"]["workout_plans"]["Row"];
export type PlanDayRow = Database["public"]["Tables"]["workout_plan_days"]["Row"];
export type PlanExerciseRow = Database["public"]["Tables"]["workout_plan_exercises"]["Row"] & {
  exercises: { id: string; name: string; primary_muscle: Database["public"]["Enums"]["muscle_group"]; equipment: string | null } | null;
};
export type PlanDayWithExercises = PlanDayRow & { workout_plan_exercises: PlanExerciseRow[] };
export type PlanSummary = PlanRow & { workout_plan_days: { id: string; name: string; weekdays: number[]; workout_plan_exercises: { count: number }[] }[] };

const SUMMARY_SELECT = "*, workout_plan_days(id, name, weekdays, workout_plan_exercises(count))";

export function canManagePlansOf(viewer: Viewer, ownerId: string) {
  return ownerId === viewer.id || (viewer.couple?.role === "admin" && viewer.couple.partner?.id === ownerId);
}

export async function getPlansOverview() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_plans")
    .select(SUMMARY_SELECT)
    .order("status")
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Não foi possível carregar os planejamentos.");
  const plans = (data ?? []) as unknown as PlanSummary[];
  return {
    viewer,
    mine: plans.filter((p) => p.owner_id === viewer.id),
    partner: plans.filter((p) => p.owner_id !== viewer.id),
  };
}

export async function getPlanDetail(planId: string) {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data: plan } = await supabase.from("workout_plans").select("*").eq("id", planId).maybeSingle();
  if (!plan) notFound();
  const { data: days, error } = await supabase
    .from("workout_plan_days")
    .select("*, workout_plan_exercises(*, exercises(id, name, primary_muscle, equipment))")
    .eq("plan_id", planId)
    .order("position")
    .order("position", { referencedTable: "workout_plan_exercises" });
  if (error) throw new Error("Não foi possível carregar o planejamento.");
  const ownerName = plan.owner_id === viewer.id ? "Você" : (viewer.couple?.partner?.displayName ?? "Seu par");
  return {
    viewer,
    plan,
    days: (days ?? []) as unknown as PlanDayWithExercises[],
    canManage: canManagePlansOf(viewer, plan.owner_id),
    ownerName,
  };
}

/** Dias de treino disponíveis para iniciar sessões (próprios + compartilhados). */
export async function getStartableDays() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data } = await supabase
    .from("workout_plans")
    .select("id, title, owner_id, workout_plan_days(id, name, focus, weekdays, position, workout_plan_exercises(count))")
    .eq("status", "active")
    .order("updated_at", { ascending: false })
    .order("position", { referencedTable: "workout_plan_days" });
  type Row = { id: string; title: string; owner_id: string; workout_plan_days: { id: string; name: string; focus: string | null; weekdays: number[]; position: number; workout_plan_exercises: { count: number }[] }[] };
  const plans = (data ?? []) as unknown as Row[];
  return { viewer, plans };
}
