import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser, deleteTestUsers, integrationEnabled, linkCouple, type TestUser } from "./helpers";

describe.skipIf(!integrationEnabled)("Metas: dono, escopo e compartilhamento", () => {
  let ana: TestUser, beto: TestUser, outro: TestUser;
  let coupleId: string;

  beforeAll(async () => {
    [ana, beto, outro] = await Promise.all([createTestUser("MetaAna"), createTestUser("MetaBeto"), createTestUser("MetaOutro")]);
    coupleId = (await linkCouple(ana, beto)).couple_id;
  });
  afterAll(async () => deleteTestUsers([ana, beto, outro]));

  it("dono e casal são definidos pelo banco, não pelo cliente", async () => {
    const { data, error } = await ana.client
      .from("user_goals")
      .insert({ title: "[TESTE] Meta", metric: "weekly_sessions", target_value: 3, user_id: beto.id })
      .select()
      .single();
    expect(error).toBeNull();
    expect(data?.user_id).toBe(ana.id);
    expect(data?.couple_id).toBeNull();

    const couple = await beto.client
      .from("user_goals")
      .insert({ title: "[TESTE] Juntos 8x", scope: "couple", metric: "joint_sessions_month", target_value: 8 })
      .select()
      .single();
    expect(couple.data?.couple_id).toBe(coupleId);
  });

  it("meta do casal é editável pelos dois; outro casal não vê", async () => {
    const { data: g } = await ana.client.from("user_goals").select("id").eq("scope", "couple").single();
    const upd = await ana.client.from("user_goals").update({ target_value: 10 }).eq("id", g!.id).select("target_value");
    expect(Number(upd.data?.[0]?.target_value)).toBe(10);
    const seen = await outro.client.from("user_goals").select("id").eq("id", g!.id);
    expect(seen.data).toHaveLength(0);
    // escopo não pode ser trocado para "sequestrar" a meta
    await beto.client.from("user_goals").update({ scope: "individual" }).eq("id", g!.id);
    const after = await ana.client.from("user_goals").select("scope").eq("id", g!.id).single();
    expect(after.data?.scope).toBe("couple");
  });

  it("meta individual do par: visível só com compartilhamento de progresso e nunca editável", async () => {
    const { data: mine } = await ana.client.from("user_goals").select("id").eq("scope", "individual").single();
    const visible = await beto.client.from("user_goals").select("id").eq("id", mine!.id);
    expect(visible.data).toHaveLength(1);

    const upd = await beto.client.from("user_goals").update({ target_value: 99 }).eq("id", mine!.id).select();
    expect(upd.data).toHaveLength(0);
    const del = await beto.client.from("user_goals").delete().eq("id", mine!.id).select();
    expect(del.data).toHaveLength(0);

    await ana.client.from("user_sharing_preferences").update({ share_progress_stats: false }).eq("user_id", ana.id);
    const hidden = await beto.client.from("user_goals").select("id").eq("id", mine!.id);
    expect(hidden.data).toHaveLength(0);
    await ana.client.from("user_sharing_preferences").update({ share_progress_stats: true }).eq("user_id", ana.id);
  });

  it("notificações: cada um lê e limpa apenas as próprias", async () => {
    const { data: mineList } = await ana.client.from("notifications").select("id, user_id");
    expect((mineList ?? []).every((n) => n.user_id === ana.id)).toBe(true);
    const del = await beto.client.from("notifications").delete().eq("user_id", ana.id).select();
    expect(del.data).toHaveLength(0);
  });
});
