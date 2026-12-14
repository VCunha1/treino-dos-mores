import "server-only";
import { createClient, type ServerSupabase } from "@/lib/supabase/server";
import { goalProgress, type GoalMetric } from "@/lib/stats/goals";
import { addDays } from "@/lib/stats/metrics";
import type { SessionPoint } from "@/lib/stats/period";
import { dateSP, todayISO } from "@/utils/format";
import { getMySessionPoints } from "./stats";
import { getViewer } from "./viewer";

/** Melhor carga por exercício a partir do histórico (respeita a RLS de progresso). */
async function bestLoads(supabase: ServerSupabase, userId: string, exerciseIds: string[]) {
  const map = new Map<string, number>();
  if (exerciseIds.length === 0) return map;
  const { data } = await supabase
    .from("exercise_history")
    .select("exercise_id, max_load_kg")
    .eq("user_id", userId)
    .in("exercise_id", exerciseIds)
    .not("max_load_kg", "is", null)
    .limit(5000);
  for (const r of data ?? []) map.set(r.exercise_id, Math.max(map.get(r.exercise_id) ?? 0, Number(r.max_load_kg)));
  return map;
}

async function historyPoints(supabase: ServerSupabase, userId: string, since: string): Promise<SessionPoint[]> {
  const { data } = await supabase
    .from("exercise_history")
    .select("session_id, performed_at, total_volume_kg")
    .eq("user_id", userId)
    .gte("performed_at", `${since}T00:00:00-03:00`)
    .limit(5000);
  const by = new Map<string, SessionPoint>();
  for (const r of data ?? []) {
    const p = by.get(r.session_id) ?? { date: dateSP(r.performed_at), volume: 0 };
    p.volume += Number(r.total_volume_kg);
    by.set(r.session_id, p);
  }
  return [...by.values()];
}

export async function getGoalsPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const today = todayISO();
  const since = addDays(today, -40);
  const partnerId = viewer.couple?.partner?.id ?? null;

  const { data: goals, error } = await supabase
    .from("user_goals")
    .select("*, exercises(name)")
    .order("status")
    .order("created_at", { ascending: false });
  if (error) throw new Error("Não foi possível carregar as metas.");

  const all = goals ?? [];
  const exIds = (uid: string) => [...new Set(all.filter((g) => g.user_id === uid && g.exercise_id).map((g) => g.exercise_id!))];
  const [mine, myBest, theirs, theirBest] = await Promise.all([
    getMySessionPoints(supabase, viewer.id, since),
    bestLoads(supabase, viewer.id, exIds(viewer.id)),
    partnerId ? historyPoints(supabase, partnerId, since) : Promise.resolve([]),
    partnerId ? bestLoads(supabase, partnerId, exIds(partnerId)) : Promise.resolve(new Map<string, number>()),
  ]);
  // Treinos juntos são os mesmos para os dois: usam a participação de quem está vendo.
  const jointMine = mine.filter((p) => p.joint);

  const withProgress = all.map((g) => {
    const isPartnerGoal = g.user_id !== viewer.id && g.scope === "individual";
    const ctx = isPartnerGoal
      ? { today, sessions: g.metric === "joint_sessions_month" ? jointMine : theirs, bestLoad: theirBest }
      : { today, sessions: mine, bestLoad: myBest };
    return {
      ...g,
      metric: g.metric as GoalMetric,
      target_value: Number(g.target_value),
      manual_progress: g.manual_progress === null ? null : Number(g.manual_progress),
      exerciseName: g.exercises?.name ?? null,
      progress: goalProgress({ ...g, metric: g.metric as GoalMetric, target_value: Number(g.target_value), manual_progress: g.manual_progress === null ? null : Number(g.manual_progress) }, ctx),
      editable: g.user_id === viewer.id || g.scope === "couple",
      isPartnerGoal,
    };
  });

  return {
    viewer,
    today,
    mine: withProgress.filter((g) => g.scope === "individual" && g.user_id === viewer.id),
    couple: withProgress.filter((g) => g.scope === "couple"),
    partner: withProgress.filter((g) => g.isPartnerGoal),
  };
}

export type GoalView = Awaited<ReturnType<typeof getGoalsPage>>["mine"][number];
