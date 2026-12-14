"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/utils/errors";

export async function createInvitationAction(validHours: number): Promise<ActionResult<{ code: string }>> {
  const hours = z.number().int().min(1).max(336).safeParse(validHours);
  if (!hours.success) return { ok: false, error: "Validade inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_couple_invitation", { p_valid_hours: hours.data });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true, data: { code: data.code } };
}

export async function revokeInvitationAction(invitationId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(invitationId).success) return { ok: false, error: "Convite inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_couple_invitation", { p_invitation_id: invitationId });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

export async function acceptInvitationAction(code: string): Promise<ActionResult> {
  const parsed = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/, "Código deve ter 8 caracteres.").safeParse(code);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_couple_invitation", { p_code: parsed.data });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

export async function leaveCoupleAction(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_couple");
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

export async function transferAdminAction(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_couple_admin");
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true };
}

const sharingSchema = z.object({
  share_workout_activity: z.boolean(),
  share_progress_stats: z.boolean(),
  share_personal_records: z.boolean(),
  share_plans: z.boolean(),
}).partial();

export async function updateSharingAction(values: z.infer<typeof sharingSchema>): Promise<ActionResult> {
  const parsed = sharingSchema.safeParse(values);
  if (!parsed.success) return { ok: false, error: "Dados inválidos." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sessão expirada." };
  const { error } = await supabase.from("user_sharing_preferences").update(parsed.data).eq("user_id", user.id);
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true };
}
