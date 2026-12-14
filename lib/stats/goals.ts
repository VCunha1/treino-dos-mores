/** Progresso de metas calculado a partir de dados reais de treino. Funções puras. */
import { round2, weekStart } from "./metrics";
import type { SessionPoint } from "./period";

export type GoalMetric =
  | "exercise_max_load" | "weekly_sessions" | "monthly_sessions"
  | "monthly_volume" | "joint_sessions_month" | "custom";

export const GOAL_METRICS: Record<GoalMetric, { label: string; unit: string; auto: boolean; couple: boolean }> = {
  exercise_max_load: { label: "Carga máxima em um exercício", unit: "kg", auto: true, couple: false },
  weekly_sessions: { label: "Treinos na semana", unit: "treinos", auto: true, couple: false },
  monthly_sessions: { label: "Treinos no mês", unit: "treinos", auto: true, couple: false },
  monthly_volume: { label: "Volume no mês", unit: "kg", auto: true, couple: false },
  joint_sessions_month: { label: "Treinos juntos no mês", unit: "treinos", auto: true, couple: true },
  custom: { label: "Personalizada (progresso manual)", unit: "", auto: false, couple: true },
};

export type GoalLike = {
  metric: GoalMetric;
  target_value: number;
  manual_progress: number | null;
  exercise_id: string | null;
  unit: string | null;
};

export type GoalContext = {
  today: string;
  /** treinos concluídos de quem está vendo a meta */
  sessions: SessionPoint[];
  /** melhor carga registrada por exercício */
  bestLoad: Map<string, number>;
};

export function goalProgress(goal: GoalLike, ctx: GoalContext) {
  const week = weekStart(ctx.today);
  const month = ctx.today.slice(0, 7);
  const thisWeek = ctx.sessions.filter((s) => s.date >= week && s.date <= ctx.today);
  const thisMonth = ctx.sessions.filter((s) => s.date.startsWith(month));
  let current: number;
  switch (goal.metric) {
    case "exercise_max_load": current = goal.exercise_id ? ctx.bestLoad.get(goal.exercise_id) ?? 0 : 0; break;
    case "weekly_sessions": current = thisWeek.length; break;
    case "monthly_sessions": current = thisMonth.length; break;
    case "monthly_volume": current = round2(thisMonth.reduce((n, s) => n + s.volume, 0)); break;
    case "joint_sessions_month": current = thisMonth.filter((s) => s.joint).length; break;
    default: current = Number(goal.manual_progress ?? 0);
  }
  const target = Number(goal.target_value);
  const percent = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
  const unit = goal.metric === "custom" ? goal.unit ?? "" : GOAL_METRICS[goal.metric].unit;
  return { current, target, percent, reached: current >= target, unit };
}
