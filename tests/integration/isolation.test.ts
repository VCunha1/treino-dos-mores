import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPlan, createTestUser, deleteTestUsers, integrationEnabled, linkCouple, type TestUser } from "./helpers";

describe.skipIf(!integrationEnabled)("Isolamento de dados e permissões de planejamento", () => {
  let adminA: TestUser, partnerA: TestUser, adminB: TestUser, partnerB: TestUser;

  beforeAll(async () => {
    [adminA, partnerA, adminB, partnerB] = await Promise.all([
      createTestUser("AdminA"), createTestUser("ParceiraA"), createTestUser("AdminB"), createTestUser("ParceiraB"),
    ]);
    await linkCouple(adminA, partnerA);
    await linkCouple(adminB, partnerB);
  });
  afterAll(async () => deleteTestUsers([adminA, partnerA, adminB, partnerB]));

  it("dados físicos privados não são visíveis nem ao parceiro", async () => {
    await partnerA.client.from("profile_private").update({ weight_kg: 60, limitations: "joelho" }).eq("user_id", partnerA.id);
    const { data } = await adminA.client.from("profile_private").select("*");
    expect(data?.map((r) => r.user_id)).toEqual([adminA.id]);
  });

  it("parceiro vê nome do par, mas outro casal não", async () => {
    const own = await adminA.client.from("profiles").select("id");
    expect(own.data?.map((r) => r.id).sort()).toEqual([adminA.id, partnerA.id].sort());
    const other = await adminB.client.from("profiles").select("id").eq("id", adminA.id);
    expect(other.data).toHaveLength(0);
  });

  it("cada pessoa cria o próprio planejamento; created_by é definido pelo servidor", async () => {
    const { plan } = await partnerA.client
      .from("workout_plans")
      .insert({ owner_id: partnerA.id, title: "[TESTE] Meu plano", created_by: adminB.id })
      .select()
      .single()
      .then((r) => ({ plan: r.data }));
    expect(plan?.created_by).toBe(partnerA.id);
  });

  it("administrador cria e edita planejamento da parceira", async () => {
    const { plan, planExercise } = await createPlan(adminA.client, partnerA.id, { title: "[TESTE] Plano da parceira" });
    expect(plan.owner_id).toBe(partnerA.id);
    const upd = await adminA.client.from("workout_plan_exercises").update({ sets: 4 }).eq("id", planExercise.id).select();
    expect(upd.data?.[0]?.sets).toBe(4);
    // parceira vê e recebe notificação de alteração
    const seen = await partnerA.client.from("workout_plans").select("id").eq("id", plan.id);
    expect(seen.data).toHaveLength(1);
    const notes = await partnerA.client.from("notifications").select("type").eq("type", "plan_changed");
    expect(notes.data?.length).toBeGreaterThan(0);
  });

  it("parceira não pode criar nem editar planejamentos do administrador", async () => {
    const ins = await partnerA.client.from("workout_plans").insert({ owner_id: adminA.id, title: "x" }).select();
    expect(ins.error).not.toBeNull();
    const { plan } = await createPlan(adminA.client, adminA.id);
    const upd = await partnerA.client.from("workout_plans").update({ title: "hackeado" }).eq("id", plan.id).select();
    expect(upd.data ?? []).toHaveLength(0);
    const del = await partnerA.client.from("workout_plans").delete().eq("id", plan.id).select();
    expect(del.data ?? []).toHaveLength(0);
  });

  it("dono não pode ser trocado por update", async () => {
    const { plan } = await createPlan(partnerA.client, partnerA.id);
    await partnerA.client.from("workout_plans").update({ owner_id: adminB.id }).eq("id", plan.id);
    const { data } = await partnerA.client.from("workout_plans").select("owner_id").eq("id", plan.id).single();
    expect(data?.owner_id).toBe(partnerA.id);
  });

  it("outro casal não acessa nem altera planejamentos", async () => {
    const { plan, day } = await createPlan(adminA.client, adminA.id);
    for (const u of [adminB, partnerB]) {
      expect((await u.client.from("workout_plans").select("id").eq("id", plan.id)).data).toHaveLength(0);
      expect((await u.client.from("workout_plan_days").select("id").eq("id", day.id)).data).toHaveLength(0);
      const upd = await u.client.from("workout_plans").update({ title: "x" }).eq("id", plan.id).select();
      expect(upd.data ?? []).toHaveLength(0);
      const ins = await u.client.from("workout_plan_days").insert({ plan_id: plan.id, name: "invasão" }).select();
      expect(ins.error).not.toBeNull();
    }
    // admin de outro casal não gerencia pessoa de fora
    const ins2 = await adminB.client.from("workout_plans").insert({ owner_id: partnerA.id, title: "x" }).select();
    expect(ins2.error).not.toBeNull();
  });

  it("compartilhamento de planos respeita a preferência do dono", async () => {
    const { plan } = await createPlan(adminA.client, adminA.id);
    expect((await partnerA.client.from("workout_plans").select("id").eq("id", plan.id)).data).toHaveLength(1);
    await adminA.client.from("user_sharing_preferences").update({ share_plans: false }).eq("user_id", adminA.id);
    expect((await partnerA.client.from("workout_plans").select("id").eq("id", plan.id)).data).toHaveLength(0);
    await adminA.client.from("user_sharing_preferences").update({ share_plans: true }).eq("user_id", adminA.id);
  });

  it("duplicar planejamento copia dias e exercícios", async () => {
    const { plan } = await createPlan(partnerA.client, partnerA.id);
    const { data: newId, error } = await partnerA.client.rpc("duplicate_workout_plan", { p_plan_id: plan.id });
    expect(error).toBeNull();
    const { data } = await partnerA.client
      .from("workout_plans")
      .select("title, workout_plan_days(workout_plan_exercises(id))")
      .eq("id", newId)
      .single();
    expect(data?.title).toContain("(cópia)");
    expect(data?.workout_plan_days[0].workout_plan_exercises).toHaveLength(1);
    const foreign = await adminB.client.rpc("duplicate_workout_plan", { p_plan_id: plan.id });
    expect(foreign.error).not.toBeNull();
  });

  it("exercício personalizado: visível ao casal, invisível a outro casal", async () => {
    const { data: ex } = await partnerA.client
      .from("exercises")
      .insert({ owner_id: partnerA.id, name: "[TESTE] Meu exercício", primary_muscle: "glutes" })
      .select()
      .single();
    expect((await adminA.client.from("exercises").select("id").eq("id", ex!.id)).data).toHaveLength(1);
    expect((await adminB.client.from("exercises").select("id").eq("id", ex!.id)).data).toHaveLength(0);
    const spoof = await adminB.client.from("exercises").insert({ owner_id: partnerA.id, name: "x", primary_muscle: "abs" }).select();
    expect(spoof.error).not.toBeNull();
  });

  it("usuário anônimo não lê nada", async () => {
    const { anonClient } = await import("./helpers");
    const c = anonClient();
    expect((await c.from("profiles").select("id")).data ?? []).toHaveLength(0);
    expect((await c.from("workout_plans").select("id")).data ?? []).toHaveLength(0);
    expect((await c.from("menstrual_cycles").select("id")).data ?? []).toHaveLength(0);
  });
});
