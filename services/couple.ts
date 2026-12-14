import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "./viewer";

export async function getCouplePageData() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const [{ data: invitation }, { data: sharing }] = await Promise.all([
    viewer.couple
      ? supabase
          .from("couple_invitations")
          .select("id, code, expires_at")
          .eq("couple_id", viewer.couple.id)
          .eq("status", "pending")
          .gt("expires_at", new Date().toISOString())
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("user_sharing_preferences").select("*").eq("user_id", viewer.id).single(),
  ]);
  return {
    viewer,
    pendingInvitation: invitation,
    sharing: sharing ?? { share_workout_activity: true, share_progress_stats: true, share_personal_records: true, share_plans: true },
  };
}
