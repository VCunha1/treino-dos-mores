import "server-only";
import { cache } from "react";
import { createClient, type ServerSupabase } from "@/lib/supabase/server";
import { weeklyStreak } from "@/lib/stats/metrics";
import { comparePeriods, inRange, periodRange, shiftMonth, timeline, type PeriodKey, type SessionPoint } from "@/lib/stats/period";
import { dateSP, todayISO } from "@/utils/format";
import { getViewer } from "./viewer";

/** Início do dia em São Paulo, como timestamp para filtros. */
const startOfDaySP = (date: string) => `${date}T00:00:00-03:00`;

/** Meus treinos concluídos (tabela de participação: inclui duração e tipo). */
export async function getMySessionPoints(supabase: ServerSupabase, userId: string, since: string): Promise<SessionPoint[]> {
  const { data, error } = await supabase
    .from("workout_session_participants")
    .select("finished_at, total_volume_kg, duration_seconds, workout_sessions(kind)")
    .eq("user_id", userId)
    .eq("status", "finished")
    .gte("finished_at", startOfDaySP(since))
    .order("finished_at")
    .limit(2000);
  if (error) throw new Error("Não foi possível carregar suas estatísticas.");
  return (data ?? [])
    .filter((r) => r.finished_at)
    .map((r) => ({
      date: dateSP(r.finished_at!),
      volume: Number(r.total_volume_kg ?? 0),
      durationSeconds: r.duration_seconds ?? 0,
      joint: r.workout_sessions?.kind === "joint",
    }));
}

/**
 * Treinos de uma pessoa a partir do histórico por exercício. Para o par, a RLS só
 * devolve linhas se ele(a) compartilha "estatísticas de progresso".
 */
async function getHistorySessionPoints(supabase: ServerSupabase, userId: string, since: string): Promise<SessionPoint[]> {
  const { data, error } = await supabase
    .from("exercise_history")
    .select("session_id, performed_at, total_volume_kg")
    .eq("user_id", userId)
    .gte("performed_at", startOfDaySP(since))
    .limit(5000);
  if (error) throw new Error("Não foi possível carregar as estatísticas.");
  const bySession = new Map<string, SessionPoint>();
  for (const r of data ?? []) {
    const p = bySession.get(r.session_id) ?? { date: dateSP(r.performed_at), volume: 0 };
    p.volume += Number(r.total_volume_kg);
    bySession.set(r.session_id, p);
  }
  return [...bySession.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export type ExerciseSeries = {
  id: string;
  name: string;
  points: { date: string; maxLoad: number | null; e1rm: number | null; volume: number }[];
};

export async function getMyEvolution(period: PeriodKey, month: string) {
  const viewer = await getViewer();
  const supabase = await createClient();
  const today = todayISO();
  const range = periodRange(period, today);
  const streakSince = periodRange("12m", today).from;
  const since = range.prevFrom < streakSince ? range.prevFrom : streakSince;

  const [points, history, records, calendar] = await Promise.all([
    getMySessionPoints(supabase, viewer.id, since),
    supabase
      .from("exercise_history")
      .select("exercise_id, performed_at, max_load_kg, estimated_1rm_kg, total_volume_kg, exercises(name)")
      .eq("user_id", viewer.id)
      .gte("performed_at", startOfDaySP(range.from))
      .order("performed_at")
      .limit(5000),
    supabase
      .from("personal_records")
      .select("exercise_id, record_type, value, reps, load_kg, achieved_at, is_baseline, exercises(name)")
      .eq("user_id", viewer.id)
      .in("record_type", ["max_load", "estimated_1rm"])
      .order("value", { ascending: false })
      .limit(1000),
    supabase
      .from("workout_session_participants")
      .select("finished_at, workout_sessions(kind)")
      .eq("user_id", viewer.id)
      .eq("status", "finished")
      .gte("finished_at", startOfDaySP(`${month}-01`))
      .lt("finished_at", startOfDaySP(`${shiftMonth(month, 1)}-01`)),
  ]);
  if (history.error || records.error || calendar.error) throw new Error("Não foi possível carregar sua evolução.");

  // Evolução de carga por exercício (ordenado pelos mais frequentes)
  const series = new Map<string, ExerciseSeries>();
  for (const h of history.data ?? []) {
    const s = series.get(h.exercise_id) ?? { id: h.exercise_id, name: h.exercises?.name ?? "Exercício", points: [] };
    s.points.push({
      date: dateSP(h.performed_at),
      maxLoad: h.max_load_kg === null ? null : Number(h.max_load_kg),
      e1rm: h.estimated_1rm_kg === null ? null : Number(h.estimated_1rm_kg),
      volume: Number(h.total_volume_kg),
    });
    series.set(h.exercise_id, s);
  }

  // Melhor marca por exercício + recordes batidos no período
  const best = new Map<string, { exerciseId: string; name: string; maxLoad: number | null; e1rm: number | null; achievedAt: string }>();
  for (const r of records.data ?? []) {
    const b = best.get(r.exercise_id) ?? { exerciseId: r.exercise_id, name: r.exercises?.name ?? "Exercício", maxLoad: null, e1rm: null, achievedAt: r.achieved_at };
    if (r.record_type === "max_load" && b.maxLoad === null) { b.maxLoad = Number(r.value); b.achievedAt = r.achieved_at; }
    if (r.record_type === "estimated_1rm" && b.e1rm === null) b.e1rm = Number(r.value);
    best.set(r.exercise_id, b);
  }
  const recentRecords = (records.data ?? [])
    .filter((r) => !r.is_baseline && r.record_type === "max_load" && inRange(dateSP(r.achieved_at), range.from, range.to))
    .sort((a, b) => b.achieved_at.localeCompare(a.achieved_at))
    .slice(0, 8)
    .map((r) => ({ name: r.exercises?.name ?? "Exercício", value: Number(r.value), reps: r.reps, date: dateSP(r.achieved_at) }));

  const calendarDays: Record<string, { count: number; joint: boolean }> = {};
  for (const c of calendar.data ?? []) {
    if (!c.finished_at) continue;
    const d = dateSP(c.finished_at);
    const cur = calendarDays[d] ?? { count: 0, joint: false };
    calendarDays[d] = { count: cur.count + 1, joint: cur.joint || c.workout_sessions?.kind === "joint" };
  }

  return {
    viewer,
    today,
    range,
    comparison: comparePeriods(points, range),
    timeline: timeline(points, range),
    streak: weeklyStreak(points.map((p) => p.date), today),
    exercises: [...series.values()].sort((a, b) => b.points.length - a.points.length),
    bests: [...best.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    recentRecords,
    calendarDays,
  };
}

/** Preferências de compartilhamento do par (legíveis apenas pelo próprio casal). */
export const getPartnerSharing = cache(async (partnerId: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("user_sharing_preferences")
    .select("share_workout_activity, share_progress_stats, share_personal_records")
    .eq("user_id", partnerId)
    .maybeSingle();
  return data ?? { share_workout_activity: false, share_progress_stats: false, share_personal_records: false };
});

/**
 * Progresso do casal: compara cada pessoa com ela mesma (variação percentual e
 * consistência), nunca cargas absolutas entre os dois.
 */
export async function getCoupleEvolution(period: PeriodKey) {
  const viewer = await getViewer();
  const partner = viewer.couple?.partner ?? null;
  if (!partner) return { viewer, partner: null } as const;
  const supabase = await createClient();
  const today = todayISO();
  const range = periodRange(period, today);
  const [sharing, mine, theirs, myParticipations] = await Promise.all([
    getPartnerSharing(partner.id),
    getHistorySessionPoints(supabase, viewer.id, range.prevFrom),
    getHistorySessionPoints(supabase, partner.id, range.prevFrom),
    getMySessionPoints(supabase, viewer.id, range.prevFrom),
  ]);
  const joint = comparePeriods(myParticipations.filter((p) => p.joint), range);
  const me = { comparison: comparePeriods(mine, range), timeline: timeline(mine, range), streak: weeklyStreak(mine.map((p) => p.date), today) };
  const them = sharing.share_progress_stats
    ? { comparison: comparePeriods(theirs, range), timeline: timeline(theirs, range), streak: weeklyStreak(theirs.map((p) => p.date), today) }
    : null;
  return { viewer, partner, range, sharing, me, them, joint } as const;
}
