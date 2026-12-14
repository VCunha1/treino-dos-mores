import "server-only";
import { createClient, type ServerSupabase } from "@/lib/supabase/server";
import { MUSCLE_LABELS } from "@/lib/constants";
import { goalProgress, GOAL_METRICS, type GoalMetric } from "@/lib/stats/goals";
import { addDays } from "@/lib/stats/metrics";
import type { PlanOperation, PlanShape } from "@/lib/ai/schema";
import { dateSP, todayISO } from "@/utils/format";
import { getMySessionPoints } from "./stats";
import { getViewer } from "./viewer";

/** Categorias de dados que o usuário pode autorizar o AI Coach a usar. */
export const CONTEXT_CATEGORIES = {
  preferencias: { label: "Objetivos e preferências", description: "Nível, objetivos, equipamentos e dias de treino", default: true },
  planos: { label: "Planejamentos", description: "Seus planejamentos ativos e exercícios", default: true },
  historico: { label: "Histórico de treinos", description: "Frequência e cargas das últimas 8 semanas", default: true },
  recordes: { label: "Recordes", description: "Suas melhores cargas por exercício", default: true },
  metas: { label: "Metas", description: "Metas ativas e progresso", default: true },
  fisico: { label: "Dados físicos e limitações", description: "Idade, altura, peso e limitações informadas", default: false },
  ciclo: { label: "Cycle Sync", description: "Fase estimada e disposição (sem notas)", default: false },
} as const;
export type ContextCategory = keyof typeof CONTEXT_CATEGORIES;

type PlanRow = {
  id: string; title: string; goal: string | null; split_type: string;
  workout_plan_days: {
    id: string; name: string; focus: string | null; position: number; weekdays: number[];
    workout_plan_exercises: { id: string; exercise_id: string; position: number; sets: number; reps_min: number; reps_max: number; initial_load_kg: number | null; rest_seconds: number; technique: string; exercises: { name: string } | null }[];
  }[];
};

/** Planejamentos ativos do próprio usuário (os únicos que o Coach pode sugerir alterar). */
export async function getOwnActivePlans(supabase: ServerSupabase, userId: string): Promise<PlanRow[]> {
  const { data } = await supabase
    .from("workout_plans")
    .select("id, title, goal, split_type, workout_plan_days(id, name, focus, position, weekdays, workout_plan_exercises(id, exercise_id, position, sets, reps_min, reps_max, initial_load_kg, rest_seconds, technique, exercises(name)))")
    .eq("owner_id", userId)
    .eq("status", "active")
    .order("updated_at", { ascending: false })
    .limit(5);
  return (data ?? []) as unknown as PlanRow[];
}

export function planShape(p: PlanRow): PlanShape {
  return {
    id: p.id,
    days: p.workout_plan_days.map((d) => ({
      id: d.id,
      exercises: d.workout_plan_exercises.map((e) => ({ id: e.id, exercise_id: e.exercise_id, sets: e.sets, reps_min: e.reps_min, reps_max: e.reps_max, rest_seconds: e.rest_seconds })),
    })),
  };
}

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/**
 * Monta o contexto apenas com as categorias autorizadas. Retorna também as
 * categorias efetivamente usadas (registradas em ai_messages.context_used).
 */
export async function buildCoachContext(categories: ContextCategory[]) {
  const viewer = await getViewer();
  const supabase = await createClient();
  const want = new Set(categories);
  const used: ContextCategory[] = [];
  const parts: string[] = [`Data de hoje: ${todayISO()}. Nome: ${viewer.displayName.replace(/^\[TESTE\]\s*/, "") || "usuário"}.`];
  let plans: PlanRow[] = [];
  let catalog = new Set<string>();

  if (want.has("preferencias")) {
    const [{ data: prefs }, { data: priv }] = await Promise.all([
      supabase.from("user_preferences").select("training_goals, available_equipment, preferred_weekdays, session_duration_minutes").eq("user_id", viewer.id).maybeSingle(),
      supabase.from("profile_private").select("training_level").eq("user_id", viewer.id).maybeSingle(),
    ]);
    if (prefs || priv) {
      parts.push([
        "## Objetivos e preferências",
        `Nível: ${priv?.training_level ?? "não informado"}`,
        `Objetivos: ${prefs?.training_goals?.join(", ") || "não informados"}`,
        `Equipamentos: ${prefs?.available_equipment?.join(", ") || "não informados"}`,
        `Dias preferidos: ${prefs?.preferred_weekdays?.map((d) => WEEKDAYS[d]).join(", ") || "não informados"}`,
        `Duração por treino: ${prefs?.session_duration_minutes ? `${prefs.session_duration_minutes} min` : "não informada"}`,
      ].join("\n"));
      used.push("preferencias");
    }
  }

  if (want.has("fisico")) {
    const { data: priv } = await supabase.from("profile_private").select("birth_date, sex, height_cm, weight_kg, limitations").eq("user_id", viewer.id).maybeSingle();
    if (priv) {
      const age = priv.birth_date ? Math.floor((Date.now() - new Date(priv.birth_date).getTime()) / (365.25 * 864e5)) : null;
      parts.push([
        "## Dados físicos",
        `Idade: ${age ?? "não informada"}; sexo: ${priv.sex ?? "não informado"}; altura: ${priv.height_cm ? `${priv.height_cm} cm` : "não informada"}; peso: ${priv.weight_kg ? `${priv.weight_kg} kg` : "não informado"}`,
        `Limitações informadas: ${priv.limitations || "nenhuma"}`,
      ].join("\n"));
      used.push("fisico");
    }
  }

  if (want.has("planos")) {
    plans = await getOwnActivePlans(supabase, viewer.id);
    const { data: ex } = await supabase.from("exercises").select("id, name, primary_muscle, equipment").order("name").limit(400);
    catalog = new Set((ex ?? []).map((e) => e.id));
    if (plans.length === 0) {
      parts.push("## Planejamentos\nNenhum planejamento ativo.");
    } else {
      parts.push("## Planejamentos ativos (IDs para sugestões)\n" + plans.map((p) => [
        `Planejamento "${p.title}" [plan_id=${p.id}] divisão ${p.split_type}${p.goal ? `, objetivo: ${p.goal}` : ""}`,
        ...[...p.workout_plan_days].sort((a, b) => a.position - b.position).map((d) => [
          `  Dia "${d.name}"${d.focus ? ` (${d.focus})` : ""} [plan_day_id=${d.id}]${d.weekdays.length ? ` dias: ${d.weekdays.map((w) => WEEKDAYS[w]).join("/")}` : ""}`,
          ...[...d.workout_plan_exercises].sort((a, b) => a.position - b.position).map((e) =>
            `    - ${e.exercises?.name ?? "?"} [plan_exercise_id=${e.id}]: ${e.sets}x${e.reps_min}-${e.reps_max}, carga inicial ${e.initial_load_kg ?? "—"} kg, descanso ${e.rest_seconds}s${e.technique !== "none" ? `, técnica ${e.technique}` : ""}`),
        ].join("\n")),
      ].join("\n")).join("\n"));
      parts.push("## Catálogo de exercícios (exercise_id | nome | músculo | equipamento)\n" +
        (ex ?? []).map((e) => `${e.id} | ${e.name} | ${MUSCLE_LABELS[e.primary_muscle] ?? e.primary_muscle} | ${e.equipment ?? "—"}`).join("\n"));
    }
    used.push("planos");
  }

  if (want.has("historico")) {
    const since = addDays(todayISO(), -56);
    const [points, { data: hist }] = await Promise.all([
      getMySessionPoints(supabase, viewer.id, since),
      supabase.from("exercise_history").select("performed_at, total_sets, total_reps, max_load_kg, best_set_reps, exercises(name)").eq("user_id", viewer.id)
        .gte("performed_at", `${since}T00:00:00-03:00`).order("performed_at", { ascending: false }).limit(150),
    ]);
    const byEx = new Map<string, string[]>();
    for (const h of hist ?? []) {
      const name = h.exercises?.name ?? "?";
      const list = byEx.get(name) ?? [];
      if (list.length < 5) list.push(`${dateSP(h.performed_at)}: ${h.total_sets} séries, máx ${h.max_load_kg ?? "—"} kg × ${h.best_set_reps ?? "—"}`);
      byEx.set(name, list);
    }
    parts.push([
      "## Histórico (últimas 8 semanas)",
      `Treinos concluídos: ${points.length} (${points.filter((p) => p.joint).length} em dupla). Datas: ${points.map((p) => p.date).join(", ") || "nenhuma"}`,
      ...[...byEx.entries()].map(([n, l]) => `- ${n}: ${l.join("; ")}`),
    ].join("\n"));
    used.push("historico");
  }

  if (want.has("recordes")) {
    const { data } = await supabase.from("personal_records").select("value, reps, achieved_at, exercises(name)")
      .eq("user_id", viewer.id).eq("record_type", "max_load").order("value", { ascending: false }).limit(200);
    const best = new Map<string, string>();
    for (const r of data ?? []) {
      const n = r.exercises?.name ?? "?";
      if (!best.has(n)) best.set(n, `${r.value} kg${r.reps ? ` × ${r.reps}` : ""} em ${dateSP(r.achieved_at)}`);
    }
    parts.push("## Melhores cargas\n" + ([...best.entries()].map(([n, v]) => `- ${n}: ${v}`).join("\n") || "Nenhum registro."));
    used.push("recordes");
  }

  if (want.has("metas")) {
    const today = todayISO();
    const [{ data: goals }, points] = await Promise.all([
      supabase.from("user_goals").select("title, metric, target_value, manual_progress, exercise_id, unit, deadline, exercises(name)")
        .eq("status", "active").or(`user_id.eq.${viewer.id},scope.eq.couple`).limit(20),
      getMySessionPoints(supabase, viewer.id, addDays(today, -40)),
    ]);
    const lines = (goals ?? []).map((g) => {
      const p = goalProgress({ metric: g.metric as GoalMetric, target_value: Number(g.target_value), manual_progress: g.manual_progress === null ? null : Number(g.manual_progress), exercise_id: g.exercise_id, unit: g.unit }, { today, sessions: points, bestLoad: new Map() });
      const value = g.metric === "exercise_max_load" ? "ver recordes" : `${p.current}/${p.target} ${p.unit}`;
      return `- ${g.title} (${GOAL_METRICS[g.metric as GoalMetric]?.label ?? g.metric}${g.exercises?.name ? `: ${g.exercises.name}` : ""}): ${value}${g.deadline ? `, prazo ${g.deadline}` : ""}`;
    });
    parts.push("## Metas ativas\n" + (lines.join("\n") || "Nenhuma."));
    used.push("metas");
  }

  if (want.has("ciclo")) {
    // Retorna null se o módulo estiver desligado ou sem autorização de uso pela IA.
    const { data } = await supabase.rpc("get_my_cycle_ai_context");
    if (data) {
      parts.push("## Cycle Sync (autorizado pela usuária; previsões são estimativas)\n" + JSON.stringify(data));
      used.push("ciclo");
    }
  }

  return { viewer, context: parts.join("\n\n"), used, plans, catalog };
}

/** Linha legível do que uma operação muda (mostrada antes de aplicar). */
export type ChangeLine = {
  index: number;
  kind: "update" | "replace" | "add" | "remove";
  title: string;
  details: { field: string; label: string; from: string; to: string }[];
};

const FIELD_LABELS: Record<string, string> = {
  sets: "Séries", reps_min: "Reps mín.", reps_max: "Reps máx.", initial_load_kg: "Carga inicial (kg)", rest_seconds: "Descanso (s)", notes: "Notas",
};

/** Descreve cada operação comparando com o estado ATUAL do planejamento. */
export async function describeOperations(supabase: ServerSupabase, planId: string, ops: PlanOperation[]): Promise<{ planTitle: string; lines: ChangeLine[] }> {
  const { data: plan } = await supabase
    .from("workout_plans")
    .select("title, workout_plan_days(id, name, workout_plan_exercises(id, sets, reps_min, reps_max, initial_load_kg, rest_seconds, notes, exercises(name)))")
    .eq("id", planId)
    .maybeSingle();
  const exIds = ops.flatMap((o) => ("exercise_id" in o ? [o.exercise_id] : []));
  const { data: exs } = exIds.length ? await supabase.from("exercises").select("id, name").in("id", exIds) : { data: [] as { id: string; name: string }[] };
  const exName = new Map((exs ?? []).map((e) => [e.id, e.name]));
  const days = plan?.workout_plan_days ?? [];
  const pe = new Map(days.flatMap((d) => d.workout_plan_exercises.map((e) => [e.id, { ...e, dayName: d.name }] as const)));
  const dayName = new Map(days.map((d) => [d.id, d.name]));
  const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

  const lines: ChangeLine[] = ops.map((o, index) => {
    if (o.op === "add_exercise") {
      return {
        index, kind: "add", title: `Adicionar ${exName.get(o.exercise_id) ?? "exercício"} em ${dayName.get(o.plan_day_id) ?? "dia"}`,
        details: [
          { field: "sets", label: "Séries", from: "—", to: String(o.sets) },
          { field: "reps", label: "Repetições", from: "—", to: `${o.reps_min}–${o.reps_max}` },
          { field: "initial_load_kg", label: "Carga inicial (kg)", from: "—", to: show(o.initial_load_kg) },
          { field: "rest_seconds", label: "Descanso (s)", from: "—", to: String(o.rest_seconds) },
        ],
      };
    }
    const cur = pe.get(o.plan_exercise_id);
    const name = cur?.exercises?.name ?? "exercício (removido do plano)";
    if (o.op === "remove_exercise") return { index, kind: "remove", title: `Remover ${name} de ${cur?.dayName ?? "—"}`, details: [] };
    if (o.op === "replace_exercise") {
      return { index, kind: "replace", title: `Trocar exercício em ${cur?.dayName ?? "—"}`, details: [{ field: "exercise", label: "Exercício", from: name, to: exName.get(o.exercise_id) ?? "—" }] };
    }
    return {
      index, kind: "update", title: `Ajustar ${name}`,
      details: Object.entries(o.fields).map(([field, to]) => ({
        field, label: FIELD_LABELS[field] ?? field, from: show(cur?.[field as keyof typeof cur]), to: show(to),
      })),
    };
  });
  return { planTitle: plan?.title ?? "Planejamento", lines };
}

/** Dados da página do AI Coach (somente do próprio usuário, via RLS). */
export async function getCoachPage(conversationId: string | null) {
  const viewer = await getViewer();
  const supabase = await createClient();
  const [{ data: conversations }, { data: cyclePrefs }] = await Promise.all([
    supabase.from("ai_conversations").select("id, title, updated_at").order("updated_at", { ascending: false }).limit(30),
    supabase.from("cycle_sharing_preferences").select("module_enabled, allow_ai_usage").eq("user_id", viewer.id).maybeSingle(),
  ]);
  const current = conversationId ? (conversations ?? []).find((c) => c.id === conversationId) ?? null : null;
  let messages: { id: string; role: string; content: string; context_used: string[]; created_at: string }[] = [];
  let suggestions: {
    id: string; message_id: string | null; title: string; rationale: string | null; status: string;
    planTitle: string; lines: ChangeLine[]; decided_at: string | null;
  }[] = [];
  if (current) {
    const [{ data: msgs }, { data: sugg }] = await Promise.all([
      supabase.from("ai_messages").select("id, role, content, context_used, created_at").eq("conversation_id", current.id).order("created_at"),
      supabase.from("ai_suggestions").select("id, message_id, plan_id, title, rationale, status, changes, applied_changes, decided_at").eq("conversation_id", current.id).order("created_at"),
    ]);
    messages = msgs ?? [];
    suggestions = await Promise.all((sugg ?? []).map(async (s) => {
      const ops = ((s.status === "applied" ? s.applied_changes : s.changes) as { operations?: PlanOperation[] } | null)?.operations ?? [];
      const described = await describeOperations(supabase, s.plan_id, ops);
      return { id: s.id, message_id: s.message_id, title: s.title, rationale: s.rationale, status: s.status, decided_at: s.decided_at, ...described };
    }));
  }
  return {
    viewer,
    conversations: conversations ?? [],
    current,
    messages,
    suggestions,
    cycleAvailable: Boolean(cyclePrefs?.module_enabled && cyclePrefs?.allow_ai_usage),
  };
}
