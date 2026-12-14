import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient, type ServerSupabase } from "@/lib/supabase/server";

export type PartnerInfo = { id: string; displayName: string; avatarUrl: string | null };
export type CoupleInfo = { id: string; role: "admin" | "partner"; partner: PartnerInfo | null };
export type Viewer = {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  onboardingCompleted: boolean;
  cycleSyncEnabled: boolean;
  couple: CoupleInfo | null;
};

export async function signAvatar(supabase: ServerSupabase, path: string | null) {
  if (!path) return null;
  const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

/** Usuário autenticado + perfil + vínculo do casal. Memoizado por requisição. */
export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/entrar");

  const [{ data: profile }, { data: membership }, { data: cyclePrefs }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("couple_members").select("couple_id, role").eq("user_id", user.id).maybeSingle(),
    supabase.from("cycle_sharing_preferences").select("module_enabled").eq("user_id", user.id).maybeSingle(),
  ]);

  let couple: CoupleInfo | null = null;
  if (membership) {
    const { data: other } = await supabase
      .from("couple_members")
      .select("user_id, profiles(id, display_name, avatar_path)")
      .eq("couple_id", membership.couple_id)
      .neq("user_id", user.id)
      .maybeSingle();
    const p = other?.profiles;
    couple = {
      id: membership.couple_id,
      role: membership.role as "admin" | "partner",
      partner: p ? { id: p.id, displayName: p.display_name, avatarUrl: await signAvatar(supabase, p.avatar_path) } : null,
    };
  }

  return {
    id: user.id,
    email: user.email ?? "",
    displayName: profile?.display_name ?? "",
    avatarUrl: await signAvatar(supabase, profile?.avatar_path ?? null),
    onboardingCompleted: profile?.onboarding_completed ?? false,
    cycleSyncEnabled: cyclePrefs?.module_enabled ?? false,
    couple,
  };
});
