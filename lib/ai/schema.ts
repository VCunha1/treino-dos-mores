/**
 * Formato da resposta do AI Coach e validação das sugestões de alteração.
 * Puro (sem dependências de servidor) para ser testável.
 */
import * as z from "zod/v4";

/** Operação como o modelo a descreve (formato plano, todos os campos presentes). */
const ModelOperation = z.object({
  op: z.enum(["update_exercise", "replace_exercise", "add_exercise", "remove_exercise"]),
  plan_exercise_id: z.string().nullable().describe("ID do exercício no planejamento (update/replace/remove)"),
  plan_day_id: z.string().nullable().describe("ID do dia do planejamento (add)"),
  exercise_id: z.string().nullable().describe("ID do exercício do catálogo (replace/add)"),
  sets: z.number().nullable(),
  reps_min: z.number().nullable(),
  reps_max: z.number().nullable(),
  initial_load_kg: z.number().nullable(),
  rest_seconds: z.number().nullable(),
  notes: z.string().nullable(),
});

export const CoachOutput = z.object({
  reply: z.string().describe("Resposta ao usuário em português do Brasil"),
  suggestion: z
    .object({
      plan_id: z.string(),
      title: z.string(),
      rationale: z.string(),
      operations: z.array(ModelOperation),
    })
    .nullable()
    .describe("Proposta de alteração no planejamento, ou null quando não houver"),
});
export type CoachOutput = z.infer<typeof CoachOutput>;
export type ModelOperation = z.infer<typeof ModelOperation>;

/** Operação no formato aceito por decide_ai_suggestion. */
export type PlanOperation =
  | { op: "update_exercise"; plan_exercise_id: string; fields: Partial<Record<"sets" | "reps_min" | "reps_max" | "initial_load_kg" | "rest_seconds", number> & { notes: string }> }
  | { op: "replace_exercise"; plan_exercise_id: string; exercise_id: string }
  | { op: "add_exercise"; plan_day_id: string; exercise_id: string; sets: number; reps_min: number; reps_max: number; initial_load_kg: number | null; rest_seconds: number }
  | { op: "remove_exercise"; plan_exercise_id: string };

/** Estrutura conhecida do planejamento, usada para validar o que o modelo propôs. */
export type PlanShape = {
  id: string;
  days: { id: string; exercises: { id: string; exercise_id: string; sets: number; reps_min: number; reps_max: number; rest_seconds: number }[] }[];
};

const LIMITS = {
  sets: [1, 20], reps_min: [1, 100], reps_max: [1, 100], initial_load_kg: [0, 1000], rest_seconds: [0, 900],
} as const;
type NumField = keyof typeof LIMITS;

function inLimit(field: NumField, v: number | null): v is number {
  return v !== null && Number.isFinite(v) && v >= LIMITS[field][0] && v <= LIMITS[field][1];
}

/**
 * Converte e valida as operações propostas. Descarta tudo o que não pertence ao
 * planejamento informado, que use exercícios fora do catálogo ou valores fora dos
 * limites. Nunca confia em IDs vindos do modelo.
 */
export function normalizeOperations(ops: ModelOperation[], plan: PlanShape, catalog: Set<string>): PlanOperation[] {
  const planExercises = new Map(plan.days.flatMap((d) => d.exercises.map((e) => [e.id, e] as const)));
  const dayIds = new Set(plan.days.map((d) => d.id));
  const out: PlanOperation[] = [];
  const touched = new Set<string>();

  for (const o of ops.slice(0, 20)) {
    if (o.op === "add_exercise") {
      if (!o.plan_day_id || !dayIds.has(o.plan_day_id) || !o.exercise_id || !catalog.has(o.exercise_id)) continue;
      const repsMin = inLimit("reps_min", o.reps_min) ? Math.round(o.reps_min) : 8;
      const repsMax = inLimit("reps_max", o.reps_max) ? Math.max(repsMin, Math.round(o.reps_max)) : Math.max(repsMin, 12);
      out.push({
        op: "add_exercise",
        plan_day_id: o.plan_day_id,
        exercise_id: o.exercise_id,
        sets: inLimit("sets", o.sets) ? Math.round(o.sets) : 3,
        reps_min: repsMin,
        reps_max: repsMax,
        initial_load_kg: inLimit("initial_load_kg", o.initial_load_kg) ? Math.round(o.initial_load_kg * 4) / 4 : null,
        rest_seconds: inLimit("rest_seconds", o.rest_seconds) ? Math.round(o.rest_seconds) : 90,
      });
      continue;
    }
    if (!o.plan_exercise_id || !planExercises.has(o.plan_exercise_id) || touched.has(o.plan_exercise_id)) continue;
    const current = planExercises.get(o.plan_exercise_id)!;
    if (o.op === "remove_exercise") {
      out.push({ op: "remove_exercise", plan_exercise_id: o.plan_exercise_id });
      touched.add(o.plan_exercise_id);
    } else if (o.op === "replace_exercise") {
      if (!o.exercise_id || !catalog.has(o.exercise_id) || o.exercise_id === current.exercise_id) continue;
      out.push({ op: "replace_exercise", plan_exercise_id: o.plan_exercise_id, exercise_id: o.exercise_id });
      touched.add(o.plan_exercise_id);
    } else {
      const fields: Extract<PlanOperation, { op: "update_exercise" }>["fields"] = {};
      for (const f of ["sets", "reps_min", "reps_max", "rest_seconds"] as const) {
        if (inLimit(f, o[f]) && Math.round(o[f]!) !== current[f]) fields[f] = Math.round(o[f]!);
      }
      if (inLimit("initial_load_kg", o.initial_load_kg)) fields.initial_load_kg = Math.round(o.initial_load_kg * 4) / 4;
      if (o.notes && o.notes.trim()) fields.notes = o.notes.trim().slice(0, 1000);
      const min = fields.reps_min ?? current.reps_min;
      const max = fields.reps_max ?? current.reps_max;
      if (min > max) continue;
      if (Object.keys(fields).length === 0) continue;
      out.push({ op: "update_exercise", plan_exercise_id: o.plan_exercise_id, fields });
      touched.add(o.plan_exercise_id);
    }
  }
  return out;
}
