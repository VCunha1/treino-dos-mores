"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { getBrowserClient } from "@/lib/supabase/client";
import { flushOutbox, mergeSets, SetOutbox, type SetDraft } from "@/lib/workout/outbox";
import { friendlyError } from "@/utils/errors";
import { loadSessionBundle } from "./load-bundle";
import type { SessionBundle, SessionExerciseRow } from "./types";
import type { Database } from "@/types/database";

type SetInsert = Database["public"]["Tables"]["workout_sets"]["Insert"];

export type SyncStatus = "online" | "offline" | "syncing";

/**
 * Estado sincronizado de uma sessão de treino:
 *  - escritas de séries passam pela fila local (resiliente a quedas/refresh);
 *  - Supabase Realtime atualiza o progresso de todos os participantes;
 *  - ao reconectar, refaz a leitura completa (evita estados perdidos) e envia pendências.
 */
export function useSessionSync(initial: SessionBundle, userId: string) {
  const supabase = getBrowserClient();
  const sessionId = initial.session.id;
  const [bundle, setBundle] = useState(initial);
  const [status, setStatus] = useState<SyncStatus>("online");
  const [drafts, setDrafts] = useState<SetDraft[]>([]);
  const pendingCount = drafts.length;
  const outboxRef = useRef<SetOutbox | null>(null);
  const flushing = useRef(false);
  const refetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const outbox = useCallback(() => {
    if (!outboxRef.current) outboxRef.current = new SetOutbox(typeof window === "undefined" ? null : window.localStorage, sessionId);
    return outboxRef.current;
  }, [sessionId]);

  const refetch = useCallback(async () => {
    try {
      const fresh = await loadSessionBundle(supabase, sessionId);
      if (fresh) setBundle(fresh);
    } catch {
      setStatus("offline");
    }
  }, [supabase, sessionId]);

  const scheduleRefetch = useCallback(() => {
    if (refetchTimer.current) clearTimeout(refetchTimer.current);
    refetchTimer.current = setTimeout(() => void refetch(), 250);
  }, [refetch]);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    const ob = outbox();
    if (ob.pending().length === 0) {
      setDrafts([]);
      return;
    }
    flushing.current = true;
    setStatus("syncing");
    try {
      const res = await flushOutbox(ob, async (d) => {
        const { error } = await supabase
          .from("workout_sets")
          .upsert(
            // user_id e session_id são definidos pelo trigger workout_sets_guard no servidor
            { session_exercise_id: d.session_exercise_id, set_number: d.set_number, reps: d.reps, load_kg: d.load_kg, completed: d.completed } as SetInsert,
            { onConflict: "session_exercise_id,set_number" },
          );
        return { error: error ? { message: friendlyError(error), code: error.code } : null };
      });
      res.permanentErrors.forEach((m) => toast.error(m));
      setStatus(res.failed > 0 ? "offline" : "online");
      if (res.sent > 0 || res.permanentErrors.length) await refetch();
    } finally {
      flushing.current = false;
      setDrafts(outbox().pending());
    }
  }, [outbox, supabase, refetch]);

  // Realtime + reconexão
  useEffect(() => {
    let active = true;
    const filter = `session_id=eq.${sessionId}`;
    const channel = supabase
      .channel(`session:${sessionId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "workout_sets", filter }, scheduleRefetch)
      .on("postgres_changes", { event: "*", schema: "public", table: "workout_session_participants", filter }, scheduleRefetch)
      .on("postgres_changes", { event: "*", schema: "public", table: "workout_session_exercises", filter }, scheduleRefetch)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "workout_sessions", filter: `id=eq.${sessionId}` }, scheduleRefetch)
      .subscribe((s) => {
        if (!active) return;
        if (s === "SUBSCRIBED") {
          setStatus("online");
          void refetch();
          void flush();
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
          setStatus("offline");
        }
      });

    const goOnline = () => { void flush(); void refetch(); };
    const goOffline = () => setStatus("offline");
    const onVisible = () => document.visibilityState === "visible" && goOnline();
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    document.addEventListener("visibilitychange", onVisible);
    const retry = setInterval(() => void flush(), 10_000);
    setDrafts(outbox().pending());

    return () => {
      active = false;
      clearInterval(retry);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [supabase, sessionId, scheduleRefetch, refetch, flush, outbox]);

  // Presença: marca last_seen_at periodicamente
  useEffect(() => {
    const beat = () =>
      supabase.from("workout_session_participants").update({ last_seen_at: new Date().toISOString() })
        .eq("session_id", sessionId).eq("user_id", userId).eq("status", "active").then(() => undefined);
    void beat();
    const id = setInterval(beat, 30_000);
    return () => clearInterval(id);
  }, [supabase, sessionId, userId]);

  /** Séries do usuário mescladas com pendências locais (pendências vencem). */
  const mySets = useMemo(() => {
    const mine = bundle.sets.filter((s) => s.user_id === userId);
    return mergeSets(mine, drafts);
  }, [bundle.sets, userId, drafts]);

  const saveSet = useCallback(
    (draft: Omit<SetDraft, "updatedAt">) => {
      outbox().enqueue({ ...draft, updatedAt: Date.now() });
      setDrafts(outbox().pending());
      void flush();
    },
    [outbox, flush],
  );

  const updateMyExercise = useCallback(
    async (id: string, patch: Partial<Pick<SessionExerciseRow, "status" | "notes" | "planned_load_kg" | "planned_sets">>) => {
      setBundle((b) => ({ ...b, exercises: b.exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
      const { error } = await supabase.from("workout_session_exercises").update(patch).eq("id", id);
      if (error) {
        toast.error(friendlyError(error));
        void refetch();
      }
    },
    [supabase, refetch],
  );

  const updateMyParticipant = useCallback(
    async (patch: { state?: string; current_exercise_id?: string | null; rest_duration_seconds?: number | null; rest_ends_at?: string | null; rest_paused_remaining_seconds?: number | null }) => {
      setBundle((b) => ({ ...b, participants: b.participants.map((p) => (p.user_id === userId ? { ...p, ...patch } : p)) }));
      const { error } = await supabase.from("workout_session_participants").update(patch).eq("session_id", sessionId).eq("user_id", userId);
      if (error && !/fetch/i.test(error.message)) void refetch();
    },
    [supabase, sessionId, userId, refetch],
  );

  const updateSharedTimer = useCallback(
    async (patch: { shared_timer_duration_seconds: number | null; shared_timer_ends_at: string | null; shared_timer_paused_remaining_seconds: number | null }) => {
      setBundle((b) => ({ ...b, session: { ...b.session, ...patch } }));
      const { error } = await supabase.from("workout_sessions").update(patch).eq("id", sessionId);
      if (error) toast.error(friendlyError(error));
    },
    [supabase, sessionId],
  );

  return {
    bundle, status, pendingCount, mySets, saveSet, flush, refetch,
    updateMyExercise, updateMyParticipant, updateSharedTimer,
    clearOutbox: () => outbox().clear(),
    pendingDrafts: () => outbox().pending(),
  };
}
