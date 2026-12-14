import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createTestUser, deleteTestUsers, integrationEnabled, type TestUser } from "./helpers";

describe.skipIf(!integrationEnabled)("Convite e vínculo do casal", () => {
  let ana: TestUser, bruno: TestUser, carla: TestUser;

  beforeAll(async () => {
    [ana, bruno, carla] = await Promise.all([createTestUser("Ana"), createTestUser("Bruno"), createTestUser("Carla")]);
  });
  afterAll(async () => deleteTestUsers([ana, bruno, carla]));

  it("cria perfil e preferências automaticamente no cadastro", async () => {
    const { data } = await ana.client.from("profiles").select("*").eq("id", ana.id).single();
    expect(data?.display_name).toBe("[TESTE] Ana");
    const { data: cycle } = await ana.client.from("cycle_sharing_preferences").select("*").single();
    expect(cycle).toMatchObject({
      module_enabled: false, share_estimated_phase: false, share_next_period_prediction: false,
      share_symptoms: false, share_energy_summary: false, allow_ai_usage: false,
    });
  });

  it("cliente não consegue inserir casal ou membro diretamente", async () => {
    const { error } = await ana.client.from("couples").insert({ admin_user_id: ana.id });
    expect(error).not.toBeNull();
    const { error: e2 } = await ana.client.from("couple_members").insert({ couple_id: crypto.randomUUID(), user_id: ana.id, role: "admin" });
    expect(e2).not.toBeNull();
  });

  it("convite: código único, pré-visualização, revogação e aceite explícito", async () => {
    const { data: inv1, error } = await ana.client.rpc("create_couple_invitation", { p_valid_hours: 24 });
    expect(error).toBeNull();
    expect(inv1.code).toMatch(/^[A-Z0-9]{8}$/);

    const { data: preview } = await bruno.client.rpc("preview_couple_invitation", { p_code: inv1.code });
    expect(preview[0].inviter_name).toBe("[TESTE] Ana");

    // revogado não pode ser aceito
    expect((await ana.client.rpc("revoke_couple_invitation", { p_invitation_id: inv1.id })).error).toBeNull();
    const revoked = await bruno.client.rpc("accept_couple_invitation", { p_code: inv1.code });
    expect(revoked.error?.message).toMatch(/não está mais disponível/);

    // não pode aceitar o próprio convite
    const { data: inv2 } = await ana.client.rpc("create_couple_invitation", { p_valid_hours: 24 });
    const own = await ana.client.rpc("accept_couple_invitation", { p_code: inv2.code });
    expect(own.error).not.toBeNull();

    // aceite
    const ok = await bruno.client.rpc("accept_couple_invitation", { p_code: inv2.code.toLowerCase() });
    expect(ok.error).toBeNull();

    const { data: members } = await bruno.client.from("couple_members").select("user_id, role");
    expect(members).toHaveLength(2);
    expect(members?.find((m) => m.user_id === ana.id)?.role).toBe("admin");
    expect(members?.find((m) => m.user_id === bruno.id)?.role).toBe("partner");

    // admin recebe notificação de aceite
    const { data: notes } = await ana.client.from("notifications").select("type");
    expect(notes?.some((n) => n.type === "couple_joined")).toBe(true);
  });

  it("convite expirado é recusado", async () => {
    const [x, y] = await Promise.all([createTestUser("X"), createTestUser("Y")]);
    try {
      const { data: inv } = await x.client.rpc("create_couple_invitation", { p_valid_hours: 1 });
      await admin().from("couple_invitations").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", inv.id);
      const res = await y.client.rpc("accept_couple_invitation", { p_code: inv.code });
      expect(res.error?.message).toMatch(/expirou/);
    } finally {
      await deleteTestUsers([x, y]);
    }
  });

  it("terceira pessoa não entra em casal completo nem vê dados do casal", async () => {
    const res = await ana.client.rpc("create_couple_invitation", { p_valid_hours: 24 });
    expect(res.error?.message).toMatch(/completo/);
    const { data: couples } = await carla.client.from("couples").select("*");
    expect(couples).toHaveLength(0);
    const { data: profiles } = await carla.client.from("profiles").select("id");
    expect(profiles?.map((p) => p.id)).toEqual([carla.id]);
  });

  it("parceira não cria convites e não altera papel", async () => {
    const res = await bruno.client.rpc("create_couple_invitation", { p_valid_hours: 24 });
    expect(res.error?.message).toMatch(/administrador/);
    const upd = await bruno.client.from("couple_members").update({ role: "admin" }).eq("user_id", bruno.id).select();
    expect(upd.data ?? []).toHaveLength(0);
  });

  it("desfazer o vínculo encerra o acesso imediatamente", async () => {
    const [p, q] = await Promise.all([createTestUser("P"), createTestUser("Q")]);
    try {
      const { data: inv } = await p.client.rpc("create_couple_invitation", { p_valid_hours: 24 });
      await q.client.rpc("accept_couple_invitation", { p_code: inv.code });
      expect((await p.client.from("profiles").select("id")).data).toHaveLength(2);
      expect((await q.client.rpc("leave_couple")).error).toBeNull();
      expect((await p.client.from("profiles").select("id")).data).toHaveLength(1);
      expect((await q.client.from("profiles").select("id")).data).toHaveLength(1);
    } finally {
      await deleteTestUsers([p, q]);
    }
  });
});
