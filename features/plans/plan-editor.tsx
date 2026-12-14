"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  Archive, ArchiveRestore, ArrowDown, ArrowUp, ChevronDown, Copy, MoreVertical, Pencil, Play, Plus, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipGroup } from "@/components/ui/chips";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { EmptyState, Notice } from "@/components/ui/states";
import { ExercisePicker } from "@/features/exercises/exercise-picker";
import { startIndividualAction } from "@/features/workout/actions";
import { MUSCLE_LABELS, SPLIT_LABELS, TECHNIQUE_LABELS, WEEKDAYS } from "@/lib/constants";
import { getBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { friendlyError } from "@/utils/errors";
import { formatKg } from "@/utils/format";
import type { PlanDayWithExercises, PlanExerciseRow, PlanRow } from "@/services/plans";

type Props = {
  plan: PlanRow;
  initialDays: PlanDayWithExercises[];
  canManage: boolean;
  isOwn: boolean;
  ownerName: string;
  defaultRest: number;
};

export function PlanEditor({ plan: initialPlan, initialDays, canManage, isOwn, ownerName, defaultRest }: Props) {
  const router = useRouter();
  const supabase = getBrowserClient();
  const [plan, setPlan] = useState(initialPlan);
  const [days, setDays] = useState(initialDays);
  const [pickerDay, setPickerDay] = useState<string | null>(null);
  const [editingMeta, setEditingMeta] = useState(false);
  const [editingDay, setEditingDay] = useState<PlanDayWithExercises | "new" | null>(null);
  const [pending, start] = useTransition();

  const fail = (e: unknown): void => {
    toast.error(friendlyError(e));
  };

  async function addExercise(dayId: string, exerciseId: string) {
    const day = days.find((d) => d.id === dayId)!;
    const { data, error } = await supabase
      .from("workout_plan_exercises")
      .insert({ plan_day_id: dayId, exercise_id: exerciseId, position: day.workout_plan_exercises.length, rest_seconds: defaultRest })
      .select("*, exercises(id, name, primary_muscle, equipment)")
      .single();
    if (error) return fail(error);
    setDays((ds) => ds.map((d) => (d.id === dayId ? { ...d, workout_plan_exercises: [...d.workout_plan_exercises, data as PlanExerciseRow] } : d)));
  }

  async function updateExercise(dayId: string, id: string, patch: Partial<PlanExerciseRow>) {
    const prev = days;
    setDays((ds) => ds.map((d) => (d.id === dayId ? { ...d, workout_plan_exercises: d.workout_plan_exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) } : d)));
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { exercises: _ignored, ...dbPatch } = patch as PlanExerciseRow;
    const { error } = await supabase.from("workout_plan_exercises").update(dbPatch).eq("id", id);
    if (error) {
      setDays(prev);
      fail(error);
    }
  }

  async function removeExercise(dayId: string, id: string) {
    const { error } = await supabase.from("workout_plan_exercises").delete().eq("id", id);
    if (error) return fail(error);
    setDays((ds) => ds.map((d) => (d.id === dayId ? { ...d, workout_plan_exercises: d.workout_plan_exercises.filter((e) => e.id !== id) } : d)));
  }

  async function moveExercise(dayId: string, index: number, dir: -1 | 1) {
    const day = days.find((d) => d.id === dayId)!;
    const list = [...day.workout_plan_exercises];
    const j = index + dir;
    if (j < 0 || j >= list.length) return;
    [list[index], list[j]] = [list[j], list[index]];
    setDays((ds) => ds.map((d) => (d.id === dayId ? { ...d, workout_plan_exercises: list } : d)));
    const { error } = await supabase.rpc("reorder_plan_exercises", { p_day_id: dayId, p_ordered_ids: list.map((e) => e.id) });
    if (error) fail(error);
  }

  async function moveDay(index: number, dir: -1 | 1) {
    const list = [...days];
    const j = index + dir;
    if (j < 0 || j >= list.length) return;
    [list[index], list[j]] = [list[j], list[index]];
    setDays(list);
    const { error } = await supabase.rpc("reorder_plan_days", { p_plan_id: plan.id, p_ordered_ids: list.map((d) => d.id) });
    if (error) fail(error);
  }

  async function saveDay(values: { name: string; focus: string; weekdays: number[]; notes: string }, existing?: PlanDayWithExercises) {
    const payload = { name: values.name.trim().slice(0, 60), focus: values.focus.trim() || null, weekdays: values.weekdays, notes: values.notes.trim() || null };
    if (existing) {
      const { error } = await supabase.from("workout_plan_days").update(payload).eq("id", existing.id);
      if (error) return fail(error);
      setDays((ds) => ds.map((d) => (d.id === existing.id ? { ...d, ...payload } : d)));
    } else {
      const { data, error } = await supabase.from("workout_plan_days").insert({ ...payload, plan_id: plan.id, position: days.length }).select().single();
      if (error) return fail(error);
      setDays((ds) => [...ds, { ...data, workout_plan_exercises: [] }]);
    }
    setEditingDay(null);
  }

  async function deleteDay(id: string) {
    const { error } = await supabase.from("workout_plan_days").delete().eq("id", id);
    if (error) return fail(error);
    setDays((ds) => ds.filter((d) => d.id !== id));
    toast.success("Dia removido.");
  }

  async function setStatus(status: "active" | "archived") {
    const { error } = await supabase.from("workout_plans").update({ status }).eq("id", plan.id);
    if (error) return fail(error);
    setPlan((p) => ({ ...p, status }));
    toast.success(status === "archived" ? "Planejamento arquivado." : "Planejamento reativado.");
  }

  async function duplicate() {
    const { data, error } = await supabase.rpc("duplicate_workout_plan", { p_plan_id: plan.id });
    if (error) return fail(error);
    toast.success("Planejamento duplicado.");
    router.push(`/planejamento/${data}`);
  }

  async function deletePlan() {
    const { error } = await supabase.from("workout_plans").delete().eq("id", plan.id);
    if (error) {
      fail(error);
      return;
    }
    toast.success("Planejamento excluído.");
    router.replace("/planejamento");
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            {isOwn ? "Meu planejamento" : `Planejamento de ${ownerName}`}
          </p>
          <h1 className="font-display text-3xl font-bold uppercase tracking-wide">{plan.title}</h1>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Badge variant="neutral">{SPLIT_LABELS[plan.split_type]}</Badge>
            {plan.status === "archived" && <Badge variant="warning">Arquivado</Badge>}
          </div>
          {plan.goal && <p className="mt-2 text-sm text-muted">Objetivo: {plan.goal}</p>}
          {plan.description && <p className="mt-1 text-sm text-subtle">{plan.description}</p>}
        </div>
        {canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon" aria-label="Ações do planejamento"><MoreVertical /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => setEditingMeta(true)}><Pencil /> Editar informações</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void duplicate()}><Copy /> Duplicar</DropdownMenuItem>
              {plan.status === "active" ? (
                <DropdownMenuItem onSelect={() => void setStatus("archived")}><Archive /> Arquivar</DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => void setStatus("active")}><ArchiveRestore /> Reativar</DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <ConfirmDialog
                trigger={<DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-danger"><Trash2 /> Excluir</DropdownMenuItem>}
                title="Excluir planejamento?"
                description="Os dias e exercícios deste plano serão removidos. Treinos já realizados permanecem no histórico."
                confirmLabel="Excluir"
                onConfirm={deletePlan}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {!canManage && <Notice>Somente visualização. Apenas {ownerName} {`ou o administrador do casal`} podem editar.</Notice>}

      {days.length === 0 && (
        <EmptyState icon={Plus} title="Sem dias de treino" description="Adicione o primeiro dia deste planejamento." />
      )}

      {days.map((day, dayIndex) => (
        <Card key={day.id} className="p-0">
          <div className="flex items-start gap-3 border-b border-border/60 p-4">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl font-semibold uppercase tracking-wide">{day.name}</h2>
              {day.focus && <p className="text-sm text-muted">{day.focus}</p>}
              <div className="mt-2 flex flex-wrap gap-1">
                {WEEKDAYS.map((w, i) => (
                  <span key={w} className={cn("rounded px-1.5 py-0.5 text-[0.7rem] font-semibold", day.weekdays.includes(i) ? "bg-primary/15 text-primary" : "text-subtle/60")}>{w}</span>
                ))}
              </div>
              {day.notes && <p className="mt-2 text-xs text-subtle">{day.notes}</p>}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
              {isOwn && plan.status === "active" && day.workout_plan_exercises.length > 0 && (
                <Button size="sm" loading={pending} onClick={() => start(async () => {
                  const res = await startIndividualAction(day.id);
                  if (res && !res.ok) toast.error(res.error);
                })}>
                  <Play /> Iniciar
                </Button>
              )}
              {canManage && (
                <div className="flex">
                  <Button variant="ghost" size="icon-sm" aria-label="Mover dia para cima" disabled={dayIndex === 0} onClick={() => void moveDay(dayIndex, -1)}><ArrowUp /></Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Mover dia para baixo" disabled={dayIndex === days.length - 1} onClick={() => void moveDay(dayIndex, 1)}><ArrowDown /></Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Editar dia" onClick={() => setEditingDay(day)}><Pencil /></Button>
                  <ConfirmDialog
                    trigger={<Button variant="ghost" size="icon-sm" aria-label="Excluir dia"><Trash2 /></Button>}
                    title={`Excluir ${day.name}?`}
                    description="Os exercícios deste dia serão removidos do planejamento."
                    confirmLabel="Excluir"
                    onConfirm={() => deleteDay(day.id)}
                  />
                </div>
              )}
            </div>
          </div>
          <ul className="divide-y divide-border/50">
            {day.workout_plan_exercises.map((ex, i) => (
              <ExerciseRow
                key={ex.id}
                ex={ex}
                canManage={canManage}
                isFirst={i === 0}
                isLast={i === day.workout_plan_exercises.length - 1}
                onMove={(dir) => void moveExercise(day.id, i, dir)}
                onUpdate={(patch) => void updateExercise(day.id, ex.id, patch)}
                onRemove={() => removeExercise(day.id, ex.id)}
              />
            ))}
          </ul>
          {canManage && (
            <div className="p-3">
              <Button variant="ghost" className="w-full border border-dashed border-border" onClick={() => setPickerDay(day.id)}><Plus /> Adicionar exercício</Button>
            </div>
          )}
        </Card>
      ))}

      {canManage && <Button variant="outline" size="lg" onClick={() => setEditingDay("new")}><Plus /> Adicionar dia</Button>}

      <ExercisePicker open={!!pickerDay} onOpenChange={(o) => !o && setPickerDay(null)} onPick={(e) => pickerDay && void addExercise(pickerDay, e.id)} />

      <Dialog open={!!editingDay} onOpenChange={(o) => !o && setEditingDay(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingDay === "new" ? "Novo dia" : "Editar dia"}</DialogTitle></DialogHeader>
          {editingDay && <DayForm initial={editingDay === "new" ? undefined : editingDay} onSave={(v) => saveDay(v, editingDay === "new" ? undefined : editingDay)} />}
        </DialogContent>
      </Dialog>

      <Dialog open={editingMeta} onOpenChange={setEditingMeta}>
        <DialogContent>
          <DialogHeader><DialogTitle>Informações do planejamento</DialogTitle></DialogHeader>
          <PlanMetaForm
            plan={plan}
            onSave={async (patch) => {
              const { error } = await supabase.from("workout_plans").update(patch).eq("id", plan.id);
              if (error) return fail(error);
              setPlan((p) => ({ ...p, ...patch }));
              setEditingMeta(false);
              toast.success("Planejamento atualizado.");
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NumberInput({ label, value, onCommit, step = 1, min = 0, max, suffix, allowEmpty }: {
  label: string; value: number | null; onCommit: (v: number | null) => void; step?: number; min?: number; max: number; suffix?: string; allowEmpty?: boolean;
}) {
  const [text, setText] = useState(value?.toString() ?? "");
  return (
    <label className="grid gap-1">
      <span className="text-[0.7rem] font-semibold uppercase tracking-wide text-subtle">{label}</span>
      <div className="relative">
        <Input
          inputMode="decimal"
          value={text}
          step={step}
          className="h-11 pr-8 text-center"
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            if (text.trim() === "" && allowEmpty) return onCommit(null);
            const n = Number(text.replace(",", "."));
            if (Number.isNaN(n) || n < min || n > max) {
              setText(value?.toString() ?? "");
              return toast.error(`${label}: valor entre ${min} e ${max}.`);
            }
            if (n !== value) onCommit(n);
          }}
        />
        {suffix && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-subtle">{suffix}</span>}
      </div>
    </label>
  );
}

function ExerciseRow({ ex, canManage, isFirst, isLast, onMove, onUpdate, onRemove }: {
  ex: PlanExerciseRow; canManage: boolean; isFirst: boolean; isLast: boolean;
  onMove: (dir: -1 | 1) => void; onUpdate: (p: Partial<PlanExerciseRow>) => void; onRemove: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const reps = ex.reps_min === ex.reps_max ? `${ex.reps_min}` : `${ex.reps_min}–${ex.reps_max}`;
  return (
    <li className="px-4 py-3">
      <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{ex.exercises?.name ?? "Exercício"}</p>
          <p className="text-sm text-muted">
            {ex.sets} × {reps} · {formatKg(ex.initial_load_kg)} · {ex.rest_seconds}s
            {ex.technique !== "none" && <span className="text-primary"> · {TECHNIQUE_LABELS[ex.technique]}</span>}
          </p>
          {ex.exercises && <p className="text-xs text-subtle">{MUSCLE_LABELS[ex.exercises.primary_muscle]}</p>}
        </div>
        <ChevronDown className={cn("size-5 text-subtle transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="mt-3 grid animate-fade-in gap-3">
          {canManage ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                <NumberInput label="Séries" value={ex.sets} max={20} min={1} onCommit={(v) => onUpdate({ sets: v ?? 1 })} />
                <NumberInput label="Reps mín" value={ex.reps_min} max={200} min={1} onCommit={(v) => onUpdate({ reps_min: v ?? 1, reps_max: Math.max(v ?? 1, ex.reps_max) })} />
                <NumberInput label="Reps máx" value={ex.reps_max} max={200} min={1} onCommit={(v) => onUpdate({ reps_max: v ?? 1, reps_min: Math.min(v ?? 1, ex.reps_min) })} />
                <NumberInput label="Carga inicial" value={ex.initial_load_kg} max={1000} suffix="kg" allowEmpty onCommit={(v) => onUpdate({ initial_load_kg: v })} />
                <NumberInput label="Descanso" value={ex.rest_seconds} max={900} suffix="s" onCommit={(v) => onUpdate({ rest_seconds: v ?? 0 })} />
                <label className="grid gap-1">
                  <span className="text-[0.7rem] font-semibold uppercase tracking-wide text-subtle">Técnica</span>
                  <NativeSelect className="h-11 text-sm" value={ex.technique} onChange={(e) => onUpdate({ technique: e.target.value })}>
                    {Object.entries(TECHNIQUE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </NativeSelect>
                </label>
              </div>
              <Input placeholder="Objetivo do exercício (ex.: força, ativação de glúteo)" defaultValue={ex.objective ?? ""} maxLength={300}
                onBlur={(e) => e.target.value !== (ex.objective ?? "") && onUpdate({ objective: e.target.value || null })} />
              <Textarea placeholder="Observações (execução, cadência, cuidados)" defaultValue={ex.notes ?? ""} maxLength={1000} className="min-h-16"
                onBlur={(e) => e.target.value !== (ex.notes ?? "") && onUpdate({ notes: e.target.value || null })} />
              {ex.technique === "custom" && (
                <Input placeholder="Descreva a técnica" defaultValue={ex.technique_notes ?? ""} maxLength={500}
                  onBlur={(e) => onUpdate({ technique_notes: e.target.value || null })} />
              )}
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" disabled={isFirst} onClick={() => onMove(-1)}><ArrowUp /> Subir</Button>
                <Button variant="ghost" size="sm" disabled={isLast} onClick={() => onMove(1)}><ArrowDown /> Descer</Button>
                <span className="flex-1" />
                <ConfirmDialog
                  trigger={<Button variant="ghost" size="sm" className="text-danger"><Trash2 /> Remover</Button>}
                  title="Remover exercício?"
                  description={`${ex.exercises?.name ?? "O exercício"} será removido deste dia.`}
                  confirmLabel="Remover"
                  onConfirm={onRemove}
                />
              </div>
            </>
          ) : (
            <div className="text-sm text-muted">
              {ex.objective && <p>Objetivo: {ex.objective}</p>}
              {ex.notes && <p>Observações: {ex.notes}</p>}
              {!ex.objective && !ex.notes && <p>Sem observações.</p>}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function DayForm({ initial, onSave }: { initial?: PlanDayWithExercises; onSave: (v: { name: string; focus: string; weekdays: number[]; notes: string }) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [focus, setFocus] = useState(initial?.focus ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? []);
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setSaving(true);
        await onSave({ name, focus, weekdays, notes });
        setSaving(false);
      }}
    >
      <Field label="Nome" htmlFor="day-name"><Input id="day-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Treino A" maxLength={60} required /></Field>
      <Field label="Foco" htmlFor="day-focus"><Input id="day-focus" value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Peito e tríceps" maxLength={120} /></Field>
      <Field label="Dias da semana"><ChipGroup options={WEEKDAYS.map((label, value) => ({ value, label }))} value={weekdays} onChange={setWeekdays} /></Field>
      <Field label="Observações" htmlFor="day-notes"><Textarea id="day-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} /></Field>
      <Button type="submit" loading={saving}>Salvar</Button>
    </form>
  );
}

function PlanMetaForm({ plan, onSave }: { plan: PlanRow; onSave: (p: Partial<PlanRow>) => Promise<void> }) {
  const [title, setTitle] = useState(plan.title);
  const [description, setDescription] = useState(plan.description ?? "");
  const [goal, setGoal] = useState(plan.goal ?? "");
  const [split, setSplit] = useState(plan.split_type);
  const [startDate, setStartDate] = useState(plan.start_date ?? "");
  const [endDate, setEndDate] = useState(plan.end_date ?? "");
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (endDate && startDate && endDate < startDate) return toast.error("A data final deve ser posterior à inicial.");
        setSaving(true);
        await onSave({ title: title.trim(), description: description.trim() || null, goal: goal.trim() || null, split_type: split, start_date: startDate || null, end_date: endDate || null });
        setSaving(false);
      }}
    >
      <Field label="Nome" htmlFor="meta-title"><Input id="meta-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required /></Field>
      <Field label="Divisão" htmlFor="meta-split">
        <NativeSelect id="meta-split" value={split} onChange={(e) => setSplit(e.target.value)}>
          {Object.entries(SPLIT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Objetivo" htmlFor="meta-goal"><Input id="meta-goal" value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={300} /></Field>
      <Field label="Descrição" htmlFor="meta-desc"><Textarea id="meta-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Início" htmlFor="meta-start"><Input id="meta-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>
        <Field label="Fim" htmlFor="meta-end"><Input id="meta-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></Field>
      </div>
      <Button type="submit" loading={saving}>Salvar</Button>
    </form>
  );
}
