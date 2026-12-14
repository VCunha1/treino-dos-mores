import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { BUNDLE_SELECTS, type SessionBundle } from "./types";

/** Carrega tudo de uma sessão visível ao usuário (RLS: apenas participantes). */
export async function loadSessionBundle(supabase: SupabaseClient<Database>, sessionId: string): Promise<SessionBundle | null> {
  const [session, participants, exercises, sets] = await Promise.all([
    supabase.from("workout_sessions").select("*").eq("id", sessionId).maybeSingle(),
    supabase.from("workout_session_participants").select(BUNDLE_SELECTS.participants).eq("session_id", sessionId).order("created_at"),
    supabase.from("workout_session_exercises").select(BUNDLE_SELECTS.exercises).eq("session_id", sessionId).order("position"),
    supabase.from("workout_sets").select("*").eq("session_id", sessionId).order("set_number"),
  ]);
  if (session.error || participants.error || exercises.error || sets.error) {
    throw new Error("Falha ao carregar a sessão.");
  }
  if (!session.data) return null;
  return {
    session: session.data,
    participants: (participants.data ?? []) as SessionBundle["participants"],
    exercises: (exercises.data ?? []) as SessionBundle["exercises"],
    sets: sets.data ?? [],
  };
}
