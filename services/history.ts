import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "./viewer";

export async function getHistoryList(limit = 60) {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_session_participants")
    .select("session_id, finished_at, total_volume_kg, total_sets, total_reps, duration_seconds, workout_sessions(title, kind)")
    .eq("user_id", viewer.id)
    .eq("status", "finished")
    .order("finished_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Não foi possível carregar o histórico.");
  return { viewer, items: data ?? [] };
}

export async function getHistoryDetail(sessionId: string) {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data: session } = await supabase.from("workout_sessions").select("*").eq("id", sessionId).maybeSingle();
  if (!session) notFound();
  const [participants, exercises, sets, records, notes] = await Promise.all([
    supabase.from("workout_session_participants").select("*, profiles(display_name)").eq("session_id", sessionId),
    supabase.from("workout_session_exercises").select("*, exercises(name, primary_muscle)").eq("session_id", sessionId).order("position"),
    supabase.from("workout_sets").select("*").eq("session_id", sessionId).order("set_number"),
    supabase.from("personal_records").select("*, exercises(name)").eq("session_id", sessionId).eq("is_baseline", false),
    supabase.from("workout_session_private_notes").select("content").eq("session_id", sessionId).maybeSingle(),
  ]);
  return {
    viewer,
    session,
    participants: participants.data ?? [],
    exercises: exercises.data ?? [],
    sets: sets.data ?? [],
    records: records.data ?? [],
    privateNotes: notes.data?.content ?? "",
  };
}
