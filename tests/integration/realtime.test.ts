import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPlan, createTestUser, deleteTestUsers, integrationEnabled, linkCouple, type TestUser } from "./helpers";

function waitFor<T>(fn: () => T | undefined, timeoutMs = 10_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      const v = fn();
      if (v !== undefined) return resolve(v);
      if (Date.now() - start > timeoutMs) return reject(new Error("timeout"));
      setTimeout(tick, 100);
    };
    tick();
  });
}

describe.skipIf(!integrationEnabled)("Sincronização em tempo real (Supabase Realtime)", () => {
  let him: TestUser, her: TestUser, outsider: TestUser;

  beforeAll(async () => {
    [him, her, outsider] = await Promise.all([createTestUser("RtEle"), createTestUser("RtEla"), createTestUser("RtFora")]);
    await linkCouple(him, her);
  });
  afterAll(async () => {
    for (const u of [him, her, outsider]) await u.client.removeAllChannels();
    await deleteTestUsers([him, her, outsider]);
  });

  it("parceiro recebe séries em tempo real; pessoa de fora não recebe nada", async () => {
    const { day } = await createPlan(him.client, him.id);
    const { data: sessionId } = await him.client.rpc("create_joint_session", { p_plan_day_id: day.id });
    await her.client.rpc("join_joint_session", { p_session_id: sessionId });

    const herReceived: Array<Record<string, unknown>> = [];
    const outsiderReceived: Array<Record<string, unknown>> = [];

    for (const [u, sink] of [[her, herReceived], [outsider, outsiderReceived]] as const) {
      const { data } = await u.client.auth.getSession();
      await u.client.realtime.setAuth(data.session!.access_token);
      await new Promise<void>((resolve, reject) => {
        u.client
          .channel(`test-${u.id}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "workout_sets", filter: `session_id=eq.${sessionId}` },
            (payload) => sink.push(payload.new as Record<string, unknown>))
          .subscribe((status) => {
            if (status === "SUBSCRIBED") resolve();
            if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(new Error(status));
          });
      });
    }
    // dá tempo de o canal registrar a assinatura no servidor
    await new Promise((r) => setTimeout(r, 1500));

    const { data: ex } = await him.client.from("workout_session_exercises").select("id").eq("session_id", sessionId).eq("user_id", him.id).single();
    await him.client.from("workout_sets").insert({ session_exercise_id: ex!.id, set_number: 1, reps: 10, load_kg: 50, completed: true });

    const row = await waitFor(() => herReceived.find((r) => r.user_id === him.id));
    expect(Number(row.load_kg)).toBe(50);
    await new Promise((r) => setTimeout(r, 1500));
    expect(outsiderReceived).toHaveLength(0);
  });
});
