"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check, ChevronRight, Cloud, CloudOff, Flag, Info, ListOrdered, Loader2, Plus, ShieldAlert, SkipForward, StickyNote, X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Textarea } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress";
import { EmptyState, Notice } from "@/components/ui/states";
import { ExercisePicker } from "@/features/exercises/exercise-picker";
import { useNow } from "@/hooks/use-now";
import { MUSCLE_LABELS, TECHNIQUE_LABELS } from "@/lib/constants";
import { getBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { TimerState } from "@/lib/workout/timer";
import { friendlyError } from "@/utils/errors";
import { formatClock, formatKg } from "@/utils/format";
import { PartnerPanel } from "./partner-panel";
import { RestTimer } from "./rest-timer";
import { SetRow, type SetValue } from "./set-row";
import { SharedTimer } from "./shared-timer";
import type { SessionBundle, SessionExerciseRow } from "./types";
import { useSessionSync } from "./use-session-sync";

type Prefs = { sound_enabled: boolean; vibration_enabled: boolean; default_rest_seconds: number };

export function WorkoutRunner({
  initial,
  userId,
  prefs,
  privateNotes,
}: {
  initial: SessionBundle;
  userId: string;
  prefs: Prefs;
  privateNotes: string;
}) {
  const router = useRouter();
  const supabase = getBrowserClient();
  const sync = useSessionSync(initial, userId);
  const { bundle, mySets, saveSet, updateMyExercise, updateMyParticipant } = sync;
  const me = bundle.participants.find((p) => p.user_id === userId)!;
  const partner = bundle.participants.find((p) => p.user_id !== userId);
  const isJoint = bundle.session.kind === "joint";
  const myExercises = useMemo(() => bundle.exercises.filter((e) => e.user_id === userId), [bundle.exercises, userId]);
  const [sound, setSound] = useState(prefs.sound_enabled);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showList, setShowList] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const now = useNow(1000);

  // Exercício atual: o indicado pelo participante ou o primeiro pendente
  const current: SessionExerciseRow | undefined =
    myExercises.find((e) => e.id === me?.current_exercise_id && e.status !== "skipped") ??
    myExercises.find((e) => e.status === "in_progress") ??
    myExercises.find((e) => e.status === "pending");

  const setsFor = useCallback(
    (exId: string) => [...mySets.values()].filter((s) => s.session_exercise_id === exId),
    [mySets],
  );

  const plannedTotal = myExercises.filter((e) => e.status !== "skipped").reduce((n, e) => n + Math.max(e.planned_sets, setsFor(e.id).length), 0);
  const doneTotal = [...mySets.values()].filter((s) => s.completed).length;
  const elapsed = me?.joined_at && now !== null ? Math.floor((now - new Date(me.joined_at).getTime()) / 1000) : 0;

  const timer: TimerState = {
    durationSeconds: me?.rest_duration_seconds ?? current?.rest_seconds ?? prefs.default_rest_seconds,
    endsAt: me?.rest_ends_at ?? null,
    pausedRemaining: me?.rest_paused_remaining_seconds ?? null,
  };

  const setTimer = (t: TimerState, state?: string) =>
    void updateMyParticipant({
      rest_duration_seconds: t.durationSeconds,
      rest_ends_at: t.endsAt,
      rest_paused_remaining_seconds: t.pausedRemaining,
      ...(state ? { state } : t.endsAt || t.pausedRemaining !== null ? { state: "resting" } : {}),
    });

  // Ao abrir um exercício pendente, marca como em andamento (gera atividade compartilhada)
  const startedRef = useRef<string | null>(null);
  useEffect(() => {
    if (current && current.status === "pending" && startedRef.current !== current.id) {
      startedRef.current = current.id;
      void updateMyExercise(current.id, { status: "in_progress" });
      void updateMyParticipant({ current_exercise_id: current.id, state: me?.state === "waiting" ? "executing" : me?.state });
    }
  }, [current, me?.state, updateMyExercise, updateMyParticipant]);

  function goTo(ex: SessionExerciseRow) {
    startedRef.current = null;
    void updateMyParticipant({ current_exercise_id: ex.id, state: "executing" });
    if (ex.status === "pending" || ex.status === "skipped") void updateMyExercise(ex.id, { status: "in_progress" });
    setShowList(false);
  }

  function nextAfter(ex: SessionExerciseRow) {
    return myExercises.find((e) => e.position > ex.position && e.status === "pending") ?? myExercises.find((e) => e.id !== ex.id && e.status === "pending");
  }

  function onSetSaved(ex: SessionExerciseRow, number: number, v: SetValue) {
    saveSet({ session_exercise_id: ex.id, set_number: number, reps: v.reps, load_kg: v.load_kg, completed: v.completed });
    if (!v.completed) return;
    const doneAfter = setsFor(ex.id).filter((s) => s.completed && s.set_number !== number).length + 1;
    if (doneAfter >= ex.planned_sets) {
      void updateMyExercise(ex.id, { status: "completed" });
      const next = nextAfter(ex);
      void updateMyParticipant({ state: "exercise_done", current_exercise_id: next?.id ?? null });
      toast.success(next ? `${ex.exercises?.name} concluído! Próximo: ${next.exercises?.name}` : "Último exercício concluído! 💪");
      if (next) setTimer({ durationSeconds: ex.rest_seconds, endsAt: new Date(Date.now() + ex.rest_seconds * 1000).toISOString(), pausedRemaining: null }, "resting");
    } else {
      setTimer({ durationSeconds: ex.rest_seconds, endsAt: new Date(Date.now() + ex.rest_seconds * 1000).toISOString(), pausedRemaining: null }, "resting");
    }
  }

  function skip(ex: SessionExerciseRow) {
    void updateMyExercise(ex.id, { status: "skipped" });
    const next = nextAfter(ex);
    void updateMyParticipant({ current_exercise_id: next?.id ?? null, state: "executing" });
    toast(`${ex.exercises?.name} pulado.`);
  }

  async function addExercise(exerciseId: string) {
    const { data, error } = await supabase.rpc("add_session_exercise", { p_session_id: bundle.session.id, p_exercise_id: exerciseId });
    if (error) return void toast.error(friendlyError(error));
    await sync.refetch();
    void updateMyParticipant({ current_exercise_id: data, state: "executing" });
  }

  async function finish() {
    setFinishing(true);
    try {
      await sync.flush();
      if (sync.pendingDrafts().length > 0) {
        toast.error("Sem conexão: algumas séries ainda não foram enviadas. Elas estão salvas no aparelho — tente finalizar quando a conexão voltar.");
        return;
      }
      const { error } = await supabase.rpc("finish_session_participation", { p_session_id: bundle.session.id });
      if (error) throw error;
      sync.clearOutbox();
      router.push(`/historico/${bundle.session.id}?finalizado=1`);
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setFinishing(false);
    }
  }

  async function abandon() {
    const { error } = await supabase.rpc("abandon_session_participation", { p_session_id: bundle.session.id });
    if (error) return void toast.error(friendlyError(error));
    sync.clearOutbox();
    toast("Treino descartado.");
    router.push("/treino");
  }

  if (!me) return <Notice tone="warning">Você não participa desta sessão.</Notice>;

  return (
    <div className="grid grid-cols-1 gap-4 pb-6">
      {/* Cabeçalho */}
      <div className="grid grid-cols-1 gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{isJoint ? "Treinar juntos" : "Treino em andamento"}</p>
            <h1 className="truncate font-display text-2xl font-bold uppercase tracking-wide sm:text-3xl">{bundle.session.title}</h1>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-display text-2xl font-bold tabular-nums" aria-label="Tempo de treino">{formatClock(elapsed)}</p>
            <SyncBadge status={sync.status} pending={sync.pendingCount} />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <ProgressBar value={plannedTotal ? (doneTotal / plannedTotal) * 100 : 0} />
          <span className="shrink-0 text-xs font-semibold text-muted">{doneTotal}/{plannedTotal} séries</span>
        </div>
      </div>

      {isJoint && partner && <PartnerPanel partner={partner} bundle={bundle} />}
      {isJoint && <SharedTimer session={bundle.session} onChange={sync.updateSharedTimer} soundEnabled={sound} vibrationEnabled={prefs.vibration_enabled} />}

      {/* Exercício atual */}
      {myExercises.length === 0 ? (
        <EmptyState
          icon={ListOrdered}
          title="Treino livre"
          description="Adicione os exercícios que vai fazer agora."
          action={<Button onClick={() => setPickerOpen(true)}><Plus /> Adicionar exercício</Button>}
        />
      ) : current ? (
        <CurrentExercise
          key={current.id}
          ex={current}
          sets={setsFor(current.id)}
          onSave={(n, v) => onSetSaved(current, n, v)}
          onAddSet={() => void updateMyExercise(current.id, { planned_sets: Math.min(20, Math.max(current.planned_sets, setsFor(current.id).length) + 1) })}
          onSkip={() => skip(current)}
          onNext={() => {
            void updateMyExercise(current.id, { status: "completed" });
            const n = nextAfter(current);
            if (n) goTo(n);
            else void updateMyParticipant({ current_exercise_id: null, state: "exercise_done" });
          }}
          onChangeLoad={(kg) => void updateMyExercise(current.id, { planned_load_kg: kg })}
          onNotes={(notes) => void updateMyExercise(current.id, { notes })}
          isJoint={isJoint}
        />
      ) : (
        <Card className="text-center">
          <Check className="mx-auto mb-2 size-10 text-success" />
          <p className="font-display text-2xl font-bold uppercase">Todos os exercícios feitos</p>
          <p className="mt-1 text-sm text-muted">Finalize para registrar o treino no histórico.</p>
        </Card>
      )}

      {/* Descanso */}
      {myExercises.length > 0 && (
        <RestTimer
          timer={timer}
          onChange={(t) => setTimer(t)}
          onSkip={() => setTimer({ ...timer, endsAt: null, pausedRemaining: null }, "executing")}
          onFinish={() => void updateMyParticipant({ state: "executing" })}
          soundEnabled={sound}
          onToggleSound={() => setSound((s) => !s)}
          vibrationEnabled={prefs.vibration_enabled}
        />
      )}

      {/* Lista de exercícios */}
      <Card className="p-0">
        <button type="button" onClick={() => setShowList((s) => !s)} className="flex w-full items-center gap-3 p-4 text-left" aria-expanded={showList}>
          <ListOrdered className="size-5 text-primary" />
          <span className="flex-1 font-semibold">Exercícios do treino</span>
          <span className="text-sm text-muted">{myExercises.filter((e) => e.status === "completed").length}/{myExercises.length}</span>
          <ChevronRight className={cn("size-5 text-subtle transition-transform", showList && "rotate-90")} />
        </button>
        {showList && (
          <ul className="divide-y divide-border/50 border-t border-border/50">
            {myExercises.map((e) => {
              const done = setsFor(e.id).filter((s) => s.completed).length;
              return (
                <li key={e.id}>
                  <button type="button" onClick={() => goTo(e)} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-card-hover", e.id === current?.id && "bg-primary/5")}>
                    <StatusDot status={e.status} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.exercises?.name}</span>
                      <span className="text-xs text-subtle">{done}/{e.planned_sets} séries</span>
                    </span>
                    {e.status === "skipped" && <Badge variant="neutral">Pulado</Badge>}
                  </button>
                </li>
              );
            })}
            <li className="p-3">
              <Button variant="ghost" className="w-full border border-dashed border-border" onClick={() => setPickerOpen(true)}><Plus /> Adicionar exercício</Button>
            </li>
          </ul>
        )}
      </Card>

      <PrivateNotes sessionId={bundle.session.id} initial={privateNotes} />

      <div className="grid gap-2">
        <ConfirmDialog
          trigger={<Button size="xl" disabled={finishing}>{finishing ? <Loader2 className="animate-spin" /> : <Flag />} Finalizar treino</Button>}
          title="Finalizar treino?"
          description={
            doneTotal === 0
              ? "Nenhuma série foi concluída. O treino será registrado sem volume."
              : `${doneTotal} séries concluídas serão salvas no seu histórico.`
          }
          confirmLabel="Finalizar"
          destructive={false}
          onConfirm={finish}
        />
        <ConfirmDialog
          trigger={<Button variant="ghost" className="text-muted"><X /> Descartar treino</Button>}
          title="Descartar este treino?"
          description="As séries registradas nesta sessão não entrarão no histórico nem nas estatísticas."
          confirmLabel="Descartar"
          onConfirm={abandon}
        />
      </div>

      <ExercisePicker open={pickerOpen} onOpenChange={setPickerOpen} onPick={(e) => void addExercise(e.id)} />
    </div>
  );
}

function SyncBadge({ status, pending }: { status: string; pending: number }) {
  if (status === "offline" || pending > 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning">
        <CloudOff className="size-3.5" /> {pending > 0 ? `${pending} pendente${pending > 1 ? "s" : ""}` : "Offline"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs text-subtle">
      {status === "syncing" ? <Loader2 className="size-3.5 animate-spin" /> : <Cloud className="size-3.5" />} Salvo
    </span>
  );
}

function StatusDot({ status }: { status: string }) {
  return (
    <span className={cn(
      "inline-flex size-6 shrink-0 items-center justify-center rounded-full border text-[0.6rem]",
      status === "completed" ? "border-success bg-success text-background" : status === "in_progress" ? "border-primary text-primary" : status === "skipped" ? "border-border text-subtle" : "border-border",
    )}>
      {status === "completed" ? <Check className="size-3.5" strokeWidth={3} /> : status === "skipped" ? <SkipForward className="size-3" /> : null}
    </span>
  );
}

function CurrentExercise({
  ex, sets, onSave, onAddSet, onSkip, onNext, onChangeLoad, onNotes, isJoint,
}: {
  ex: SessionExerciseRow;
  sets: (SetValue & { set_number: number })[];
  onSave: (n: number, v: SetValue) => void;
  onAddSet: () => void;
  onSkip: () => void;
  onNext: () => void;
  onChangeLoad: (kg: number | null) => void;
  onNotes: (n: string | null) => void;
  isJoint: boolean;
}) {
  const [showInfo, setShowInfo] = useState(false);
  const rows = Math.max(ex.planned_sets, ...sets.map((s) => s.set_number));
  const repsLabel = ex.planned_reps_min === ex.planned_reps_max ? `${ex.planned_reps_min}` : `${ex.planned_reps_min}–${ex.planned_reps_max}`;
  const done = sets.filter((s) => s.completed).length;
  const lastLoad = [...sets].reverse().find((s) => s.load_kg !== null)?.load_kg ?? null;

  return (
    <Card className="animate-slide-up border-primary/30">
      <div className="mb-3 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">{ex.exercises ? MUSCLE_LABELS[ex.exercises.primary_muscle] : ""}</p>
          <h2 className="font-display text-2xl font-bold uppercase leading-tight tracking-wide">{ex.exercises?.name}</h2>
          <p className="mt-1 text-sm text-muted">
            {ex.planned_sets} × {repsLabel} reps · sugerido {formatKg(ex.planned_load_kg)} · {ex.rest_seconds}s
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {ex.technique !== "none" && <Badge>{TECHNIQUE_LABELS[ex.technique] ?? ex.technique}</Badge>}
            {ex.objective && <Badge variant="neutral">{ex.objective}</Badge>}
            <Badge variant={done >= ex.planned_sets ? "success" : "neutral"}>{done}/{ex.planned_sets} feitas</Badge>
          </div>
        </div>
        {(ex.exercises?.instructions || ex.exercises?.safety_notes) && (
          <Button variant="ghost" size="icon-sm" onClick={() => setShowInfo((s) => !s)} aria-label="Orientações de execução"><Info /></Button>
        )}
      </div>

      {showInfo && (
        <div className="mb-3 grid animate-fade-in gap-2 rounded-[var(--radius-md)] bg-surface p-3 text-sm">
          {ex.exercises?.instructions && <p className="text-muted">{ex.exercises.instructions}</p>}
          {ex.exercises?.safety_notes && <p className="flex gap-2 text-[#e8b26a]"><ShieldAlert className="size-4 shrink-0" />{ex.exercises.safety_notes}</p>}
        </div>
      )}
      {ex.notes && <p className="mb-3 rounded-[var(--radius-md)] bg-surface px-3 py-2 text-sm text-muted">📝 {ex.notes}</p>}

      <div className="mb-1 grid grid-cols-[2rem_1fr_1fr_3.5rem] gap-2 px-1 text-center text-[0.65rem] font-semibold uppercase tracking-wider text-subtle">
        <span>#</span><span>Carga</span><span>Reps</span><span>Feito</span>
      </div>
      <div className="grid gap-1">
        {Array.from({ length: rows }, (_, i) => i + 1).map((n) => {
          const v = sets.find((s) => s.set_number === n);
          return (
            <SetRow
              key={`${n}-${v ? "x" : "o"}`}
              number={n}
              value={v}
              placeholderReps={repsLabel}
              placeholderLoad={v?.load_kg ?? lastLoad ?? ex.planned_load_kg}
              onSave={(val) => onSave(n, val)}
            />
          );
        })}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Button variant="secondary" size="sm" onClick={onAddSet}><Plus /> Série</Button>
        <Button variant="secondary" size="sm" onClick={onSkip}><SkipForward /> Pular</Button>
        <Button variant="outline" size="sm" onClick={onNext}>Próximo <ChevronRight /></Button>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted"><StickyNote className="mr-1 inline size-4" />Carga sugerida e observações</summary>
        <div className="mt-2 grid gap-2">
          <label className="flex items-center gap-2">
            <span className="text-muted">Carga sugerida (kg):</span>
            <input
              inputMode="decimal"
              defaultValue={ex.planned_load_kg ?? ""}
              className="h-10 w-24 rounded-[var(--radius-sm)] border border-border bg-input px-2 text-center"
              onBlur={(e) => {
                const n = e.target.value.trim() === "" ? null : Number(e.target.value.replace(",", "."));
                if (n === null || (Number.isFinite(n) && n >= 0 && n <= 1000)) onChangeLoad(n);
              }}
            />
          </label>
          <Textarea
            defaultValue={ex.notes ?? ""}
            maxLength={1000}
            className="min-h-16"
            placeholder={isJoint ? "Observação do exercício (visível ao seu par nesta sessão)" : "Observação do exercício"}
            onBlur={(e) => e.target.value !== (ex.notes ?? "") && onNotes(e.target.value || null)}
          />
        </div>
      </details>
    </Card>
  );
}

function PrivateNotes({ sessionId, initial }: { sessionId: string; initial: string }) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const supabase = getBrowserClient();

  function onChange(v: string) {
    setValue(v);
    setSaved(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const { error } = await supabase.from("workout_session_private_notes").upsert({ session_id: sessionId, content: v }, { onConflict: "session_id,user_id" });
      if (!error) setSaved(true);
    }, 800);
  }

  return (
    <Card>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-semibold">Minhas observações</p>
        <span className="text-xs text-subtle">{saved ? "Privadas · salvas" : "Salvando…"}</span>
      </div>
      <Textarea value={value} onChange={(e) => onChange(e.target.value)} maxLength={4000} placeholder="Como você se sentiu? Só você vê estas notas." className="min-h-20" />
    </Card>
  );
}

