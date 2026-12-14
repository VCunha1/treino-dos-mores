import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser, deleteTestUsers, integrationEnabled, linkCouple, type TestUser } from "./helpers";

function daysAgo(n: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

describe.skipIf(!integrationEnabled)("Cycle Sync: privacidade, consentimento e compartilhamento seletivo", () => {
  let her: TestUser, him: TestUser, otherAdmin: TestUser, otherPartner: TestUser;

  beforeAll(async () => {
    [him, her, otherAdmin, otherPartner] = await Promise.all([
      createTestUser("Admin"), createTestUser("Usuaria"), createTestUser("OutroAdmin"), createTestUser("OutraParceira"),
    ]);
    // ele é ADMIN do casal: mesmo assim não acessa dados do ciclo dela
    await linkCouple(him, her);
    await linkCouple(otherAdmin, otherPartner);
    await her.client.from("cycle_sharing_preferences").update({ module_enabled: true }).eq("user_id", her.id);
  });
  afterAll(async () => deleteTestUsers([her, him, otherAdmin, otherPartner]));

  it("registro, edição e exclusão de ciclos e sintomas pela usuária", async () => {
    const ins = await her.client.from("menstrual_cycles").insert([
      { period_start: daysAgo(86), period_end: daysAgo(82) },
      { period_start: daysAgo(58), period_end: daysAgo(54) },
      { period_start: daysAgo(29), period_end: daysAgo(25), perceived_regularity: "regular", notes: "NOTA PRIVADA" },
    ]).select();
    expect(ins.error).toBeNull();
    const log = await her.client.from("cycle_symptom_logs").insert({
      log_date: daysAgo(0), symptoms: { cramps: 2, fatigue: 3 }, energy_level: 2, notes: "OBS PRIVADA",
    }).select().single();
    expect(log.error).toBeNull();

    const invalid = await her.client.from("cycle_symptom_logs").insert({ log_date: daysAgo(1), symptoms: { cramps: 9 } });
    expect(invalid.error).not.toBeNull();

    const upd = await her.client.from("cycle_symptom_logs").update({ energy_level: 3 }).eq("id", log.data!.id).select();
    expect(upd.data?.[0].energy_level).toBe(3);

    const { data: overview } = await her.client.rpc("get_my_cycle_overview");
    expect(overview.intervals_count).toBe(2);
    expect(overview.prediction_reliable).toBe(true);
    expect(overview.predicted_next_start).not.toBeNull();
  });

  it("parceiro (mesmo admin) não lê tabelas do ciclo em nenhuma hipótese", async () => {
    for (const table of ["menstrual_cycles", "cycle_symptom_logs", "cycle_consent_audit"]) {
      const { data } = await him.client.from(table).select("*").eq("user_id", her.id);
      expect(data ?? []).toHaveLength(0);
    }
    const { data: prefs } = await him.client.from("cycle_sharing_preferences").select("*");
    expect(prefs?.map((p) => p.user_id)).toEqual([him.id]);
    const upd = await him.client.from("menstrual_cycles").update({ notes: "x" }).eq("user_id", her.id).select();
    expect(upd.data ?? []).toHaveLength(0);
  });

  it("tudo desativado por padrão: o parceiro não recebe nenhum campo", async () => {
    const { data } = await him.client.rpc("get_partner_cycle_view");
    expect(data.shared).toEqual([]);
    expect(Object.keys(data)).toEqual(["shared"]);
  });

  it("compartilhamento por categoria e revogação imediata, com auditoria", async () => {
    await her.client.from("cycle_sharing_preferences").update({ share_symptoms: true }).eq("user_id", her.id);
    let { data } = await him.client.rpc("get_partner_cycle_view");
    expect(data.shared).toEqual(["symptoms"]);
    expect(data.recent_symptoms).toMatchObject({ cramps: 2, fatigue: 3 });
    expect(data.estimated_phase).toBeUndefined();
    expect(data.predicted_next_start).toBeUndefined();
    expect(JSON.stringify(data)).not.toMatch(/PRIVADA/);

    await her.client.from("cycle_sharing_preferences")
      .update({ share_estimated_phase: true, share_next_period_prediction: true, share_energy_summary: true })
      .eq("user_id", her.id);
    ({ data } = await him.client.rpc("get_partner_cycle_view"));
    expect(data.shared.sort()).toEqual(["energy_summary", "estimated_phase", "next_period_prediction", "symptoms"]);
    expect(data.energy_summary).toBe("moderate");
    expect(JSON.stringify(data)).not.toMatch(/PRIVADA/);

    // revogação: efeito imediato
    await her.client.from("cycle_sharing_preferences")
      .update({ share_symptoms: false, share_estimated_phase: false, share_next_period_prediction: false, share_energy_summary: false })
      .eq("user_id", her.id);
    ({ data } = await him.client.rpc("get_partner_cycle_view"));
    expect(data.shared).toEqual([]);
    expect(data.recent_symptoms).toBeUndefined();

    const { data: audit } = await her.client.from("cycle_consent_audit").select("*").eq("permission", "share_symptoms").order("changed_at");
    expect(audit?.map((a) => a.new_value)).toEqual([false, true, false]);
    expect(audit?.every((a) => a.changed_at)).toBe(true);
  });

  it("outro casal nunca recebe dados, mesmo com compartilhamento ativo", async () => {
    await her.client.from("cycle_sharing_preferences").update({ share_symptoms: true }).eq("user_id", her.id);
    const { data } = await otherAdmin.client.rpc("get_partner_cycle_view");
    expect(JSON.stringify(data ?? {})).not.toMatch(/cramps/);
    expect((await otherAdmin.client.from("cycle_symptom_logs").select("*")).data).toHaveLength(0);
    await her.client.from("cycle_sharing_preferences").update({ share_symptoms: false }).eq("user_id", her.id);
  });

  it("IA só recebe dados com autorização específica, sem observações livres", async () => {
    expect((await her.client.rpc("get_my_cycle_ai_context")).data).toBeNull();
    await her.client.from("cycle_sharing_preferences").update({ allow_ai_usage: true }).eq("user_id", her.id);
    const { data } = await her.client.rpc("get_my_cycle_ai_context");
    expect(data.recent_logs[0].symptoms).toMatchObject({ cramps: 2 });
    expect(JSON.stringify(data)).not.toMatch(/PRIVADA/);
    // o parceiro chamando a mesma função recebe apenas o próprio contexto (nulo)
    expect((await him.client.rpc("get_my_cycle_ai_context")).data).toBeNull();
    await her.client.from("cycle_sharing_preferences").update({ allow_ai_usage: false }).eq("user_id", her.id);
    expect((await her.client.rpc("get_my_cycle_ai_context")).data).toBeNull();
  });

  it("funções internas não são expostas", async () => {
    const r = await him.client.rpc("cycle_stats_internal", { p_user: her.id });
    expect(r.error).not.toBeNull();
  });

  it("ciclo irregular não gera previsão confiável", async () => {
    const u = await createTestUser("Irregular");
    try {
      await u.client.from("menstrual_cycles").insert([
        { period_start: daysAgo(100) }, { period_start: daysAgo(60) }, { period_start: daysAgo(35) },
      ]);
      const { data } = await u.client.rpc("get_my_cycle_overview");
      expect(data.prediction_reliable).toBe(false);
      expect(data.predicted_next_start).toBeNull();
    } finally {
      await deleteTestUsers([u]);
    }
  });

  it("exclusão de todos os registros pela usuária", async () => {
    expect((await her.client.rpc("delete_my_cycle_data")).error).toBeNull();
    expect((await her.client.from("menstrual_cycles").select("id")).data).toHaveLength(0);
    expect((await her.client.from("cycle_symptom_logs").select("id")).data).toHaveLength(0);
  });
});
