import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createTestUser, deleteTestUsers, integrationEnabled, linkCouple, type TestUser } from "./helpers";

// PNG 1x1 (dado de teste, não é foto de comida)
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

describe.skipIf(!integrationEnabled)("Refeições: dono, par, fotos e campos da IA", () => {
  let me: TestUser, partner: TestUser, stranger: TestUser;
  let sharedId = "", privateId = "", sharedPath = "", privatePath = "";

  beforeAll(async () => {
    [me, partner, stranger] = await Promise.all([createTestUser("Refeicoes"), createTestUser("ParRefeicoes"), createTestUser("Estranho")]);
    await linkCouple(me, partner);
    sharedPath = `${me.id}/${crypto.randomUUID()}.png`;
    privatePath = `${me.id}/${crypto.randomUUID()}.png`;
    for (const p of [sharedPath, privatePath]) {
      const up = await me.client.storage.from("meal-photos").upload(p, PIXEL, { contentType: "image/png" });
      expect(up.error).toBeNull();
    }
    const a = await me.client.from("meals").insert({ meal_type: "almoco", photo_path: sharedPath, note: "[TESTE] prato" }).select("id").single();
    const b = await me.client.from("meals").insert({ meal_type: "jantar", photo_path: privatePath, visibility: "private" }).select("id").single();
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    sharedId = a.data!.id;
    privateId = b.data!.id;
  });
  afterAll(async () => {
    await admin().storage.from("meal-photos").remove([sharedPath, privatePath]);
    await deleteTestUsers([me, partner, stranger]);
  });

  it("cliente não grava campos da análise (calorias, comentário, status)", async () => {
    const forged = await me.client.from("meals").insert({ meal_type: "lanche", photo_path: sharedPath, calories_kcal: 1, ai_comment: "x" } as never);
    expect(forged.error).not.toBeNull();
    const upd = await me.client.from("meals").update({ calories_kcal: 1, ai_status: "done" } as never).eq("id", sharedId);
    expect(upd.error).not.toBeNull();
    const ok = await me.client.from("meals").update({ note: "[TESTE] editado" }).eq("id", sharedId).select("note");
    expect(ok.data?.[0].note).toBe("[TESTE] editado");
  });

  it("não aceita foto fora da própria pasta nem dono escolhido pelo cliente", async () => {
    const otherFolder = await me.client.from("meals").insert({ meal_type: "lanche", photo_path: `${partner.id}/x.png` });
    expect(otherFolder.error).not.toBeNull();
    const otherOwner = await me.client.from("meals").insert({ user_id: partner.id, meal_type: "lanche", photo_path: `${partner.id}/x.png` } as never);
    expect(otherOwner.error).not.toBeNull();
    const upload = await me.client.storage.from("meal-photos").upload(`${partner.id}/${crypto.randomUUID()}.png`, PIXEL, { contentType: "image/png" });
    expect(upload.error).not.toBeNull();
  });

  it("par vê só as refeições compartilhadas e as fotos delas; estranho não vê nada", async () => {
    const { data } = await partner.client.from("meals").select("id").eq("user_id", me.id);
    expect(data?.map((m) => m.id)).toEqual([sharedId]);
    expect((await partner.client.storage.from("meal-photos").download(sharedPath)).error).toBeNull();
    expect((await partner.client.storage.from("meal-photos").download(privatePath)).error).not.toBeNull();

    const { data: s } = await stranger.client.from("meals").select("id").eq("user_id", me.id);
    expect(s ?? []).toHaveLength(0);
    expect((await stranger.client.storage.from("meal-photos").download(sharedPath)).error).not.toBeNull();
  });

  it("par não edita nem apaga a refeição do outro", async () => {
    const upd = await partner.client.from("meals").update({ note: "hack" }).eq("id", sharedId).select();
    expect(upd.data ?? []).toHaveLength(0);
    const del = await partner.client.from("meals").delete().eq("id", sharedId).select();
    expect(del.data ?? []).toHaveLength(0);
    const rm = await partner.client.storage.from("meal-photos").remove([sharedPath]);
    expect(rm.data ?? []).toHaveLength(0);
  });

  it("análise concluída de refeição compartilhada avisa o par (privada não)", async () => {
    const srv = admin();
    await srv.from("meals").update({ ai_status: "done", calories_kcal: 500, ai_comment: "[TESTE] comentário" }).eq("id", sharedId);
    await srv.from("meals").update({ ai_status: "done", calories_kcal: 300 }).eq("id", privateId);
    const { data: notes } = await partner.client.from("notifications").select("type, link, data");
    const meals = (notes ?? []).filter((n) => n.type === "partner_meal");
    expect(meals).toHaveLength(1);
    expect(meals[0].link).toBe("/refeicoes");
    expect((meals[0].data as { meal_id: string }).meal_id).toBe(sharedId);
  });

  it("esconder depois de compartilhar tira o acesso do par na hora", async () => {
    await me.client.from("meals").update({ visibility: "private" }).eq("id", sharedId);
    const { data } = await partner.client.from("meals").select("id").eq("user_id", me.id);
    expect(data ?? []).toHaveLength(0);
    expect((await partner.client.storage.from("meal-photos").download(sharedPath)).error).not.toBeNull();
  });
});
