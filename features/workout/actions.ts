"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/utils/errors";

const optionalUuid = z.uuid().nullable();

export async function startIndividualAction(planDayId: string | null): Promise<ActionResult> {
  const parsed = optionalUuid.safeParse(planDayId);
  if (!parsed.success) return { ok: false, error: "Treino inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_individual_session", { p_plan_day_id: parsed.data ?? undefined });
  if (error) return { ok: false, error: friendlyError(error) };
  redirect(`/treino/${data}`);
}

export async function createJointAction(planDayId: string | null): Promise<ActionResult> {
  const parsed = optionalUuid.safeParse(planDayId);
  if (!parsed.success) return { ok: false, error: "Treino inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_joint_session", { p_plan_day_id: parsed.data ?? undefined });
  if (error) return { ok: false, error: friendlyError(error) };
  redirect(`/juntos/${data}`);
}

export async function joinJointAction(sessionId: string, planDayId: string | null): Promise<ActionResult> {
  if (!z.uuid().safeParse(sessionId).success || !optionalUuid.safeParse(planDayId).success) return { ok: false, error: "Dados inválidos." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_joint_session", { p_session_id: sessionId, p_plan_day_id: planDayId ?? undefined });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true };
}

export async function declineJointAction(sessionId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(sessionId).success) return { ok: false, error: "Sessão inválida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_joint_session", { p_session_id: sessionId });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true };
}
