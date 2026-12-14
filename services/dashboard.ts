import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addDays, weeklyStreak } from "@/lib/stats/metrics";
import { currentWeekDays } from "@/lib/stats/period";
import { dateSP, todayISO, weekdaySP } from "@/utils/format";
import { getStartableDayList } from "./startable";
import { getMySessionPoints } from "./stats";
import { getActiveParticipation, getPendingJointInvites } from "./workout";

export const ACTIVITY_TEXT: Record<string, (p: Record<string, unknown>) => string> = {
  workout_started: (p) => `começou um treino${p.title ? `: ${p.title}` : ""}`,
  exercise_started: (p) => `começou ${p.exercise_name ?? "um exercício"}`,
  exercise_completed: (p) => `concluiu ${p.exercise_name ?? "um exercício"}`,
  workout_finished: (p) => `finalizou o treino${p.title ? ` ${p.title}` : ""}`,
  personal_record: (p) => `bateu um recorde${p.exercise_name ? ` em ${p.exercise_name}` : ""}`,
  joint_session_created: () => "criou um treino conjunto",
  joint_session_joined: () => "entrou no treino conjunto",
};

export async function getDashboard() {
  const [{ viewer, days }, active, invites] = await Promise.all([
    getStartableDayList({ includePartner: false }),
    getActiveParticipation(),
    getPendingJointInvites(),
  ]);
  const supabase = await createClient();
  const today = todayISO();
  const weekday = weekdaySP();
  const partnerId = viewer.couple?.partner?.id;

  const [points, prefs, activity] = await Promise.all([
    getMySessionPoints(supabase, viewer.id, addDays(today, -7 * 26)),
    supabase.from("user_preferences").select("preferred_weekdays").eq("user_id", viewer.id).maybeSingle(),
    partnerId
      ? supabase
          .from("activity_events")
          .select("id, event_type, payload, created_at")
          .eq("actor_id", partnerId)
          .neq("event_type", "exercise_started")
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [] as { id: string; event_type: string; payload: unknown; created_at: string }[] }),
  ]);

  const week = currentWeekDays(today);
  const trained = new Set(points.map((p) => p.date));
  const month = today.slice(0, 7);
  return {
    viewer,
    today,
    weekday,
    active,
    invites,
    todayDays: days.filter((d) => d.weekdays.includes(weekday)),
    hasPlans: days.length > 0,
    week: week.map((d) => ({ date: d, trained: trained.has(d), planned: (prefs.data?.preferred_weekdays ?? []).includes(new Date(`${d}T12:00:00Z`).getUTCDay()) })),
    weekCount: points.filter((p) => p.date >= week[0]).length,
    weeklyTarget: prefs.data?.preferred_weekdays.length ?? 0,
    monthCount: points.filter((p) => p.date.startsWith(month)).length,
    jointMonthCount: points.filter((p) => p.date.startsWith(month) && p.joint).length,
    streak: weeklyStreak(points.map((p) => p.date), today),
    lastWorkout: points.at(-1) ?? null,
    partnerActivity: (activity.data ?? []).map((a) => ({
      id: a.id,
      text: (ACTIVITY_TEXT[a.event_type] ?? (() => "registrou uma atividade"))((a.payload ?? {}) as Record<string, unknown>),
      at: a.created_at,
      date: dateSP(a.created_at),
    })),
  };
}

/** Saudação conforme o horário de São Paulo. */
export function greeting(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(now));
  return h < 5 ? "Boa noite" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}
