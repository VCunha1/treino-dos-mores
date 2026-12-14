import { describe, expect, it } from "vitest";
import { normalizeOperations, type ModelOperation, type PlanShape } from "@/lib/ai/schema";

const plan: PlanShape = {
  id: "plan-1",
  days: [{ id: "day-1", exercises: [{ id: "pe-1", exercise_id: "ex-squat", sets: 3, reps_min: 8, reps_max: 12, rest_seconds: 90 }] }],
};
const catalog = new Set(["ex-squat", "ex-legpress"]);
const base: ModelOperation = {
  op: "update_exercise", plan_exercise_id: null, plan_day_id: null, exercise_id: null,
  sets: null, reps_min: null, reps_max: null, initial_load_kg: null, rest_seconds: null, notes: null,
};

describe("normalização das sugestões da IA", () => {
  it("mantém apenas campos que mudam e dentro dos limites", () => {
    const ops = normalizeOperations([{ ...base, plan_exercise_id: "pe-1", sets: 4, reps_min: 8, initial_load_kg: 42.3, rest_seconds: 5000 }], plan, catalog);
    expect(ops).toEqual([{ op: "update_exercise", plan_exercise_id: "pe-1", fields: { sets: 4, initial_load_kg: 42.25 } }]);
  });

  it("descarta IDs inventados, de outro plano ou fora do catálogo", () => {
    const ops = normalizeOperations([
      { ...base, plan_exercise_id: "pe-de-outro-plano", sets: 5 },
      { ...base, op: "replace_exercise", plan_exercise_id: "pe-1", exercise_id: "ex-inexistente" },
      { ...base, op: "add_exercise", plan_day_id: "dia-falso", exercise_id: "ex-legpress" },
      { ...base, op: "remove_exercise", plan_exercise_id: null },
    ], plan, catalog);
    expect(ops).toEqual([]);
  });

  it("rejeita faixa de repetições invertida e operações sem mudança", () => {
    expect(normalizeOperations([{ ...base, plan_exercise_id: "pe-1", reps_min: 15 }], plan, catalog)).toEqual([]);
    expect(normalizeOperations([{ ...base, plan_exercise_id: "pe-1", sets: 3 }], plan, catalog)).toEqual([]);
  });

  it("adiciona com valores padrão seguros e evita duas operações no mesmo exercício", () => {
    const ops = normalizeOperations([
      { ...base, op: "add_exercise", plan_day_id: "day-1", exercise_id: "ex-legpress", sets: 4 },
      { ...base, op: "remove_exercise", plan_exercise_id: "pe-1" },
      { ...base, plan_exercise_id: "pe-1", sets: 5 },
    ], plan, catalog);
    expect(ops).toEqual([
      { op: "add_exercise", plan_day_id: "day-1", exercise_id: "ex-legpress", sets: 4, reps_min: 8, reps_max: 12, initial_load_kg: null, rest_seconds: 90 },
      { op: "remove_exercise", plan_exercise_id: "pe-1" },
    ]);
  });
});
