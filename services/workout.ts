import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadSessionBundle } from "@/features/workout/load-bundle";
import { getViewer } from "./viewer";

/** Treino em andamento do usuário (para retomar após fechar o navegador). */
export async function getActiveParticipation() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data } = await supabase
    .from("workout_session_participants")
    .select("session_id, joined_at, workout_sessions(id, kind, title, started_at)")
    .eq("user_id", viewer.id)
    .eq("status", "active")
    .maybeSingle();
  return data;
}

/** Convites de treino conjunto pendentes para o usuário. */
export async function getPendingJointInvites() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data } = await supabase
    .from("workout_session_participants")
    .select("session_id, workout_sessions!inner(id, title, status, created_by, created_at)")
    .eq("user_id", viewer.id)
    .eq("status", "invited")
    .in("workout_sessions.status", ["waiting", "active"]);
  return data ?? [];
}

export async function getSessionForViewer(sessionId: string) {
  const viewer = await getViewer();
  const supabase = await createClient();
  const [bundle, notes, prefs] = await Promise.all([
    loadSessionBundle(supabase, sessionId),
    supabase.from("workout_session_private_notes").select("content").eq("session_id", sessionId).maybeSingle(),
    supabase.from("user_preferences").select("sound_enabled, vibration_enabled, default_rest_seconds").eq("user_id", viewer.id).single(),
  ]);
  return {
    viewer,
    bundle,
    privateNotes: notes.data?.content ?? "",
    prefs: prefs.data ?? { sound_enabled: false, vibration_enabled: true, default_rest_seconds: 90 },
  };
}
