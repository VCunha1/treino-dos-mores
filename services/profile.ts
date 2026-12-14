import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "./viewer";
import type { ProfileFormData } from "@/features/profile/profile-form";

export async function getProfileFormData(): Promise<ProfileFormData> {
  const viewer = await getViewer();
  const supabase = await createClient();
  const [{ data: priv, error: e1 }, { data: prefs, error: e2 }] = await Promise.all([
    supabase.from("profile_private").select("*").eq("user_id", viewer.id).single(),
    supabase.from("user_preferences").select("*").eq("user_id", viewer.id).single(),
  ]);
  if (e1 || e2 || !priv || !prefs) throw new Error("Não foi possível carregar o perfil.");
  return { userId: viewer.id, displayName: viewer.displayName, avatarUrl: viewer.avatarUrl, private: priv, prefs };
}
