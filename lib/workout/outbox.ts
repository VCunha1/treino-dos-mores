/**
 * Fila local (write-ahead) de séries. Cada alteração de série é gravada primeiro
 * no armazenamento local e depois enviada ao Supabase via upsert idempotente
 * (chave natural: session_exercise_id + set_number). Assim:
 *  - fechar/atualizar o navegador não perde dados;
 *  - quedas de conexão são reenviadas ao reconectar;
 *  - reenvios nunca duplicam registros.
 */
export type SetDraft = {
  session_exercise_id: string;
  set_number: number;
  reps: number | null;
  load_kg: number | null;
  completed: boolean;
  /** horário local da alteração, para resolver conflitos (último vence) */
  updatedAt: number;
};

export type SetRecord = Omit<SetDraft, "updatedAt"> & { id?: string; updated_at?: string };

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const setKey = (s: Pick<SetDraft, "session_exercise_id" | "set_number">) => `${s.session_exercise_id}:${s.set_number}`;

export class SetOutbox {
  constructor(private storage: KeyValueStorage | null, private sessionId: string) {}

  private get key() {
    return `tdm:outbox:${this.sessionId}`;
  }

  read(): Record<string, SetDraft> {
    if (!this.storage) return {};
    try {
      const raw = this.storage.getItem(this.key);
      const parsed = raw ? (JSON.parse(raw) as Record<string, SetDraft>) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  private write(map: Record<string, SetDraft>) {
    if (!this.storage) return;
    if (Object.keys(map).length === 0) this.storage.removeItem(this.key);
    else this.storage.setItem(this.key, JSON.stringify(map));
  }

  enqueue(draft: SetDraft) {
    const map = this.read();
    const k = setKey(draft);
    const current = map[k];
    if (!current || current.updatedAt <= draft.updatedAt) map[k] = draft;
    this.write(map);
  }

  /** Remove a entrada somente se não houve alteração mais nova enquanto enviava. */
  ack(draft: SetDraft) {
    const map = this.read();
    const k = setKey(draft);
    if (map[k] && map[k].updatedAt <= draft.updatedAt) {
      delete map[k];
      this.write(map);
    }
  }

  pending(): SetDraft[] {
    return Object.values(this.read()).sort((a, b) => a.updatedAt - b.updatedAt);
  }

  clear() {
    this.write({});
  }
}

/** Mescla registros do servidor com rascunhos locais pendentes (pendentes vencem). */
export function mergeSets(server: SetRecord[], pending: SetDraft[]): Map<string, SetRecord & { pending: boolean }> {
  const out = new Map<string, SetRecord & { pending: boolean }>();
  for (const s of server) out.set(setKey(s), { ...s, pending: false });
  for (const p of pending) {
    const k = setKey(p);
    const base = out.get(k);
    out.set(k, { ...base, session_exercise_id: p.session_exercise_id, set_number: p.set_number, reps: p.reps, load_kg: p.load_kg, completed: p.completed, pending: true });
  }
  return out;
}

/** Envia pendências em ordem; para no primeiro erro de rede e mantém o restante na fila. */
export async function flushOutbox(
  outbox: SetOutbox,
  send: (d: SetDraft) => Promise<{ error: { message: string; code?: string } | null }>,
): Promise<{ sent: number; failed: number; permanentErrors: string[] }> {
  let sent = 0;
  const permanentErrors: string[] = [];
  for (const draft of outbox.pending()) {
    const { error } = await send(draft);
    if (!error) {
      outbox.ack(draft);
      sent++;
      continue;
    }
    // Erros de validação/permissão não se resolvem com retry: descarta e reporta.
    if (error.code && /^(22|23|42|P0)/.test(error.code)) {
      outbox.ack(draft);
      permanentErrors.push(error.message);
      continue;
    }
    return { sent, failed: outbox.pending().length, permanentErrors };
  }
  return { sent, failed: 0, permanentErrors };
}
