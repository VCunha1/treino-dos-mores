import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPlan, createTestUser, deleteTestUsers, integrationEnabled, linkCouple, type TestUser } from "./helpers";

async function myExercises(u: TestUser, sessionId: string) {
  const { data, error } = await u.client
    .from("workout_session_exercises")
    .select("*")
    .eq("session_id", sessionId)
    .eq("user_id", u.id)
    .order("position");
  if (error) throw error;
  return data;
}

describe.skipIf(!integrationEnabled)("Treino individual e conjunto", () => {
  let him: TestUser, her: TestUser, outsider: TestUser;

  beforeAll(async () => {
    [him, her, outsider] = await Promise.all([createTestUser("Ele"), createTestUser("Ela"), createTestUser("Fora")]);
    await linkCouple(him, her);
  });
  afterAll(async () => deleteTestUsers([him, her, outsider]));

  it("registro de treino individual, recuperação e histórico com recordes", async () => {
    const { day } = await createPlan(her.client, her.id, { load: 20 });
    const { data: sessionId, error } = await her.client.rpc("start_individual_session", { p_plan_day_id: day.id });
    expect(error).toBeNull();

    // impedido abrir um segundo treino
    const dup = await her.client.rpc("start_individual_session", { p_plan_day_id: day.id });
    expect(dup.error?.message).toMatch(/em andamento/);

    // "recuperação": a sessão ativa é encontrada após recarregar
    const { data: active } = await her.client
      .from("workout_session_participants").select("session_id").eq("user_id", her.id).eq("status", "active").single();
    expect(active?.session_id).toBe(sessionId);

    const [ex] = await myExercises(her, sessionId);
    expect(Number(ex.planned_load_kg)).toBe(20); // carga inicial do próprio plano

    // upsert idempotente: reenviar a mesma série não duplica
    for (let i = 0; i < 2; i++) {
      const r = await her.client.from("workout_sets").upsert(
        { session_exercise_id: ex.id, set_number: 1, reps: 12, load_kg: 20, completed: true },
        { onConflict: "session_exercise_id,set_number" },
      );
      expect(r.error).toBeNull();
    }
    await her.client.from("workout_sets").upsert(
      { session_exercise_id: ex.id, set_number: 2, reps: 10, load_kg: 22, completed: true },
      { onConflict: "session_exercise_id,set_number" },
    );
    const { data: sets } = await her.client.from("workout_sets").select("*").eq("session_exercise_id", ex.id);
    expect(sets).toHaveLength(2);
    expect(sets?.every((s) => s.user_id === her.id && s.session_id === sessionId)).toBe(true);

    const { data: summary, error: finErr } = await her.client.rpc("finish_session_participation", { p_session_id: sessionId });
    expect(finErr).toBeNull();
    expect(Number(summary.total_volume_kg)).toBe(12 * 20 + 10 * 22);
    expect(summary.total_sets).toBe(2);

    // idempotente
    const again = await her.client.rpc("finish_session_participation", { p_session_id: sessionId });
    expect(again.data.already_finished).toBe(true);

    const { data: hist } = await her.client.from("exercise_history").select("*").eq("session_id", sessionId);
    expect(hist).toHaveLength(1);
    expect(Number(hist![0].max_load_kg)).toBe(22);

    const { data: prs } = await her.client.from("personal_records").select("*").eq("session_id", sessionId);
    expect(prs?.find((p) => p.record_type === "max_load")?.is_baseline).toBe(true);

    // séries ficam travadas após finalizar
    const late = await her.client.from("workout_sets").update({ reps: 99 }).eq("session_exercise_id", ex.id).select();
    expect(late.error).not.toBeNull();

    // segundo treino: carga sugerida vem do histórico; novo recorde é detectado
    const { data: s2 } = await her.client.rpc("start_individual_session", { p_plan_day_id: day.id });
    const [ex2] = await myExercises(her, s2);
    expect(Number(ex2.planned_load_kg)).toBe(22);
    await her.client.from("workout_sets").insert({ session_exercise_id: ex2.id, set_number: 1, reps: 8, load_kg: 25, completed: true });
    const { data: sum2 } = await her.client.rpc("finish_session_participation", { p_session_id: s2 });
    expect(sum2.records.some((r: { type: string }) => r.type === "max_load")).toBe(true);
  });

  it("ninguém registra séries por outra pessoa", async () => {
    const { day } = await createPlan(her.client, her.id);
    const { data: sessionId } = await her.client.rpc("start_individual_session", { p_plan_day_id: day.id });
    const [ex] = await myExercises(her, sessionId);
    const forged = await him.client.from("workout_sets").insert({ session_exercise_id: ex.id, set_number: 1, reps: 5, load_kg: 100, completed: true });
    expect(forged.error).not.toBeNull();
    const forged2 = await him.client.from("workout_sets").insert({ session_exercise_id: ex.id, set_number: 1, reps: 5, user_id: her.id });
    expect(forged2.error).not.toBeNull();
    // e não vê a sessão individual dela
    expect((await him.client.from("workout_sessions").select("id").eq("id", sessionId)).data).toHaveLength(0);
    await her.client.rpc("abandon_session_participation", { p_session_id: sessionId });
  });

  it("treino conjunto: registros independentes, cargas nunca herdadas", async () => {
    const { day } = await createPlan(him.client, him.id, { load: 60, title: "[TESTE] Plano dele" });
    const { data: sessionId, error } = await him.client.rpc("create_joint_session", { p_plan_day_id: day.id });
    expect(error).toBeNull();

    // convite chega como notificação
    const { data: notes } = await her.client.from("notifications").select("type, link").eq("type", "joint_invite");
    expect(notes?.some((n) => n.link === `/juntos/${sessionId}`)).toBe(true);

    // pessoa de fora não vê nem entra
    expect((await outsider.client.from("workout_sessions").select("id").eq("id", sessionId)).data).toHaveLength(0);
    expect((await outsider.client.rpc("join_joint_session", { p_session_id: sessionId })).error).not.toBeNull();

    const join = await her.client.rpc("join_joint_session", { p_session_id: sessionId });
    expect(join.error).toBeNull();
    // idempotente em reconexão
    expect((await her.client.rpc("join_joint_session", { p_session_id: sessionId })).error).toBeNull();

    const [hisEx] = await myExercises(him, sessionId);
    const [herEx] = await myExercises(her, sessionId);
    expect(hisEx.id).not.toBe(herEx.id);
    expect(Number(hisEx.planned_load_kg)).toBe(60);
    // ela não tem histórico neste exercício nem é dona do plano → sem carga sugerida
    expect(herEx.planned_load_kg).not.toBe("60");

    await him.client.from("workout_sets").insert([
      { session_exercise_id: hisEx.id, set_number: 1, reps: 12, load_kg: 40, completed: true },
      { session_exercise_id: hisEx.id, set_number: 2, reps: 10, load_kg: 45, completed: true },
    ]);
    await her.client.from("workout_sets").insert([
      { session_exercise_id: herEx.id, set_number: 1, reps: 12, load_kg: 20, completed: true },
      { session_exercise_id: herEx.id, set_number: 2, reps: 12, load_kg: 22, completed: true },
    ]);

    // ambos acompanham o progresso um do outro na sessão
    const { data: allSets } = await her.client.from("workout_sets").select("user_id, load_kg").eq("session_id", sessionId);
    expect(allSets).toHaveLength(4);

    // mas não podem editar as séries do outro
    const hack = await her.client.from("workout_sets").update({ load_kg: 1 }).eq("session_exercise_id", hisEx.id).select();
    expect(hack.data ?? []).toHaveLength(0);
    const hack2 = await her.client.from("workout_session_exercises").update({ planned_load_kg: 1 }).eq("id", hisEx.id).select();
    expect(hack2.data ?? []).toHaveLength(0);
    const hack3 = await her.client.from("workout_session_participants").update({ state: "finished" }).eq("user_id", him.id).select();
    expect(hack3.data ?? []).toHaveLength(0);

    // estado e temporizador compartilhado
    const st = await her.client.from("workout_session_participants").update({ state: "resting" }).eq("session_id", sessionId).eq("user_id", her.id).select();
    expect(st.data?.[0]?.state).toBe("resting");
    const timer = await her.client.from("workout_sessions")
      .update({ shared_timer_duration_seconds: 90, shared_timer_ends_at: new Date(Date.now() + 90_000).toISOString() })
      .eq("id", sessionId).select();
    expect(timer.data?.[0]?.shared_timer_updated_by).toBe(her.id);
    const badStatus = await her.client.from("workout_sessions").update({ status: "completed" }).eq("id", sessionId);
    expect(badStatus.error).not.toBeNull();

    const r1 = await him.client.rpc("finish_session_participation", { p_session_id: sessionId });
    const r2 = await her.client.rpc("finish_session_participation", { p_session_id: sessionId });
    expect(Number(r1.data.total_volume_kg)).toBe(12 * 40 + 10 * 45);
    expect(Number(r2.data.total_volume_kg)).toBe(12 * 20 + 12 * 22);

    const { data: session } = await him.client.from("workout_sessions").select("status").eq("id", sessionId).single();
    expect(session?.status).toBe("completed");

    const { data: herHist } = await her.client.from("exercise_history").select("user_id, max_load_kg").eq("session_id", sessionId).eq("user_id", her.id);
    expect(Number(herHist?.[0].max_load_kg)).toBe(22);
    const { data: hisHist } = await him.client.from("exercise_history").select("max_load_kg").eq("session_id", sessionId).eq("user_id", him.id);
    expect(Number(hisHist?.[0].max_load_kg)).toBe(45);
  });

  it("notas privadas da sessão não são visíveis ao parceiro", async () => {
    const { data: sessionId } = await him.client.rpc("create_joint_session", {});
    await her.client.rpc("join_joint_session", { p_session_id: sessionId });
    const ins = await her.client.from("workout_session_private_notes").insert({ session_id: sessionId, content: "privado" });
    expect(ins.error).toBeNull();
    expect((await him.client.from("workout_session_private_notes").select("*")).data).toHaveLength(0);
    await him.client.rpc("abandon_session_participation", { p_session_id: sessionId });
    await her.client.rpc("abandon_session_participation", { p_session_id: sessionId });
  });
});
