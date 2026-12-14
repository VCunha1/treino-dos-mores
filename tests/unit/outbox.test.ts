import { describe, expect, it } from "vitest";
import { flushOutbox, mergeSets, SetOutbox, type SetDraft } from "@/lib/workout/outbox";

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

const draft = (n: number, at: number, extra: Partial<SetDraft> = {}): SetDraft => ({
  session_exercise_id: "ex1", set_number: n, reps: 10, load_kg: 20, completed: true, updatedAt: at, ...extra,
});

describe("fila offline de séries", () => {
  it("persiste no armazenamento e sobrevive a uma nova instância (recarregar página)", () => {
    const storage = new MemoryStorage();
    new SetOutbox(storage, "s1").enqueue(draft(1, 1));
    expect(new SetOutbox(storage, "s1").pending()).toHaveLength(1);
    expect(new SetOutbox(storage, "outra-sessao").pending()).toHaveLength(0);
  });

  it("mantém a alteração mais recente da mesma série (sem duplicar)", () => {
    const o = new SetOutbox(new MemoryStorage(), "s1");
    o.enqueue(draft(1, 5, { reps: 12 }));
    o.enqueue(draft(1, 3, { reps: 8 })); // mais antiga: ignorada
    o.enqueue(draft(1, 6, { reps: 11 }));
    expect(o.pending()).toEqual([draft(1, 6, { reps: 11 })]);
  });

  it("ack não remove alteração feita durante o envio", () => {
    const o = new SetOutbox(new MemoryStorage(), "s1");
    const first = draft(1, 1);
    o.enqueue(first);
    o.enqueue(draft(1, 2, { reps: 9 }));
    o.ack(first);
    expect(o.pending()[0].reps).toBe(9);
  });

  it("mantém pendências quando a rede falha e envia ao reconectar", async () => {
    const o = new SetOutbox(new MemoryStorage(), "s1");
    o.enqueue(draft(1, 1));
    o.enqueue(draft(2, 2));
    const offline = await flushOutbox(o, async () => ({ error: { message: "Failed to fetch" } }));
    expect(offline.sent).toBe(0);
    expect(o.pending()).toHaveLength(2);
    const sentKeys: number[] = [];
    const online = await flushOutbox(o, async (d) => { sentKeys.push(d.set_number); return { error: null }; });
    expect(online.sent).toBe(2);
    expect(sentKeys).toEqual([1, 2]);
    expect(o.pending()).toHaveLength(0);
  });

  it("descarta erros permanentes (validação/permissão) e reporta", async () => {
    const o = new SetOutbox(new MemoryStorage(), "s1");
    o.enqueue(draft(1, 1));
    const r = await flushOutbox(o, async () => ({ error: { message: "Este treino já foi encerrado.", code: "P0001" } }));
    expect(r.permanentErrors).toEqual(["Este treino já foi encerrado."]);
    expect(o.pending()).toHaveLength(0);
  });

  it("mescla servidor + pendências locais (local vence)", () => {
    const merged = mergeSets(
      [{ id: "a", session_exercise_id: "ex1", set_number: 1, reps: 5, load_kg: 10, completed: true }],
      [draft(1, 9, { reps: 7 }), draft(2, 9)],
    );
    expect(merged.get("ex1:1")).toMatchObject({ id: "a", reps: 7, pending: true });
    expect(merged.get("ex1:2")?.pending).toBe(true);
  });
});
