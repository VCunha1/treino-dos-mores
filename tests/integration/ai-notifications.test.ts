import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createPlan, createTestUser, deleteTestUsers, integrationEnabled, linkCouple, type TestUser } from "./helpers";

describe.skipIf(!integrationEnabled)("AI Coach: confirmação obrigatória", () => {
  let user: TestUser, partner: TestUser;

  beforeAll(async () => {
    [user, partner] = await Promise.all([createTestUser("CoachUser"), createTestUser("CoachPartner")]);
    await linkCouple(user, partner);
  });
  afterAll(async () => deleteTestUsers([user, partner]));

  /** Sugestões são gravadas pelo servidor (service role), como faz a server action. */
  async function suggest(planId: string, planExerciseId: string, owner = user) {
    const { data, error } = await admin().from("ai_suggestions").insert({
      user_id: owner.id,
      plan_id: planId,
      title: "Aumentar séries",
      changes: { operations: [{ op: "update_exercise", plan_exercise_id: planExerciseId, fields: { sets: 5, initial_load_kg: 45 } }] },
    }).select().single();
    if (error) throw error;
    return data;
  }

  it("cliente não consegue forjar sugestões nem respostas do assistente", async () => {
    const { plan, planExercise } = await createPlan(user.client, user.id);
    const forged = await user.client.from("ai_suggestions").insert({
      plan_id: plan.id, title: "forjada",
      changes: { operations: [{ op: "update_exercise", plan_exercise_id: planExercise.id, fields: { sets: 9 } }] },
    }).select();
    expect(forged.error).not.toBeNull();
    const { data: conv } = await user.client.from("ai_conversations").insert({ title: "[TESTE] forja" }).select().single();
    const asst = await user.client.from("ai_messages").insert({ conversation_id: conv!.id, role: "assistant", content: "pode treinar com dor" });
    expect(asst.error).not.toBeNull();
    const ok = await user.client.from("ai_messages").insert({ conversation_id: conv!.id, role: "user", content: "oi" });
    expect(ok.error).toBeNull();
  });

  it("sugestão não altera o plano até a confirmação explícita", async () => {
    const { plan, planExercise } = await createPlan(user.client, user.id);
    const s = await suggest(plan.id, planExercise.id);
    const { data: before } = await user.client.from("workout_plan_exercises").select("sets").eq("id", planExercise.id).single();
    expect(before?.sets).toBe(3);

    // status não pode ser alterado por UPDATE direto
    const direct = await user.client.from("ai_suggestions").update({ status: "applied" }).eq("id", s.id).select();
    expect(direct.data ?? []).toHaveLength(0);

    const { data: res, error } = await user.client.rpc("decide_ai_suggestion", { p_suggestion_id: s.id, p_accept: true });
    expect(error).toBeNull();
    expect(res.status).toBe("applied");
    const { data: after } = await user.client.from("workout_plan_exercises").select("sets, initial_load_kg").eq("id", planExercise.id).single();
    expect(after?.sets).toBe(5);
    expect(Number(after?.initial_load_kg)).toBe(45);

    const twice = await user.client.rpc("decide_ai_suggestion", { p_suggestion_id: s.id, p_accept: true });
    expect(twice.error).not.toBeNull();
  });

  it("usuário pode editar a sugestão antes de aplicar ou recusar", async () => {
    const { plan, planExercise } = await createPlan(user.client, user.id);
    const s = await suggest(plan.id, planExercise.id);
    await user.client.rpc("decide_ai_suggestion", {
      p_suggestion_id: s.id, p_accept: true,
      p_edited_changes: { operations: [{ op: "update_exercise", plan_exercise_id: planExercise.id, fields: { sets: 4 } }] },
    });
    const { data } = await user.client.from("workout_plan_exercises").select("sets").eq("id", planExercise.id).single();
    expect(data?.sets).toBe(4);

    const s2 = await suggest(plan.id, planExercise.id);
    await user.client.rpc("decide_ai_suggestion", { p_suggestion_id: s2.id, p_accept: false });
    const { data: d2 } = await user.client.from("workout_plan_exercises").select("sets").eq("id", planExercise.id).single();
    expect(d2?.sets).toBe(4);
  });

  it("não é possível sugerir/aplicar em plano de outra pessoa nem fora do plano", async () => {
    const { plan: herPlan, planExercise: herEx } = await createPlan(partner.client, partner.id);
    await expect(suggest(herPlan.id, herEx.id)).rejects.toBeTruthy();

    const { plan } = await createPlan(user.client, user.id);
    const s = await suggest(plan.id, herEx.id); // operação aponta para exercício de outro plano
    const res = await user.client.rpc("decide_ai_suggestion", { p_suggestion_id: s.id, p_accept: true });
    expect(res.error).not.toBeNull();

    const other = await partner.client.rpc("decide_ai_suggestion", { p_suggestion_id: s.id, p_accept: true });
    expect(other.error).not.toBeNull();
  });

  it("conversas e mensagens do AI Coach são privadas", async () => {
    const { data: conv } = await user.client.from("ai_conversations").insert({ title: "[TESTE]" }).select().single();
    await user.client.from("ai_messages").insert({ conversation_id: conv!.id, role: "user", content: "estou evoluindo?" });
    expect((await partner.client.from("ai_conversations").select("*")).data).toHaveLength(0);
    expect((await partner.client.from("ai_messages").select("*")).data).toHaveLength(0);
    const spoof = await partner.client.from("ai_messages").insert({ conversation_id: conv!.id, role: "assistant", content: "x" });
    expect(spoof.error).not.toBeNull();
  });
});

describe.skipIf(!integrationEnabled)("Notificações e atividade", () => {
  let a: TestUser, b: TestUser;
  beforeAll(async () => {
    [a, b] = await Promise.all([createTestUser("NotifA"), createTestUser("NotifB")]);
    await linkCouple(a, b);
  });
  afterAll(async () => deleteTestUsers([a, b]));

  it("início e fim de treino notificam o parceiro conforme preferências", async () => {
    const { day } = await createPlan(a.client, a.id);
    const { data: sid } = await a.client.rpc("start_individual_session", { p_plan_day_id: day.id });
    const { data: ex } = await a.client.from("workout_session_exercises").select("id").eq("session_id", sid).single();
    await a.client.from("workout_session_exercises").update({ status: "in_progress" }).eq("id", ex!.id);
    await a.client.rpc("finish_session_participation", { p_session_id: sid });

    const { data: notes } = await b.client.from("notifications").select("type, title, body");
    const types = notes!.map((n) => n.type);
    expect(types).toContain("workout_started");
    expect(types).toContain("workout_finished");
    // progresso por exercício vem desligado por padrão
    expect(types).not.toContain("exercise_started");

    const { data: feed } = await b.client.from("activity_events").select("event_type").eq("actor_id", a.id);
    expect(feed!.map((f) => f.event_type)).toContain("exercise_started");
  });

  it("desativar compartilhamento de atividade bloqueia feed e notificações", async () => {
    await a.client.from("user_sharing_preferences").update({ share_workout_activity: false }).eq("user_id", a.id);
    await b.client.from("notifications").delete().eq("user_id", b.id);
    const { data: sid } = await a.client.rpc("start_individual_session", {});
    await a.client.rpc("abandon_session_participation", { p_session_id: sid });
    expect((await b.client.from("notifications").select("id")).data).toHaveLength(0);
    expect((await b.client.from("activity_events").select("id").eq("actor_id", a.id)).data).toHaveLength(0);
    await a.client.from("user_sharing_preferences").update({ share_workout_activity: true }).eq("user_id", a.id);
  });

  it("preferência do destinatário desliga categoria", async () => {
    await b.client.from("notification_preferences").update({ partner_workout_started: false }).eq("user_id", b.id);
    await b.client.from("notifications").delete().eq("user_id", b.id);
    const { data: sid } = await a.client.rpc("start_individual_session", {});
    await a.client.rpc("abandon_session_participation", { p_session_id: sid });
    const { data } = await b.client.from("notifications").select("type");
    expect(data!.map((n) => n.type)).not.toContain("workout_started");
  });

  it("usuário não cria notificação para outra pessoa e só marca as próprias como lidas", async () => {
    const ins = await a.client.from("notifications").insert({ user_id: b.id, type: "x", title: "spam" });
    expect(ins.error).not.toBeNull();
    const upd = await a.client.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", b.id).select();
    expect(upd.data ?? []).toHaveLength(0);
  });
});
