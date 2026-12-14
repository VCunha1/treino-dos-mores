"use client";
import { useState, useTransition } from "react";
import { Dumbbell } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { ExercisePicker } from "@/features/exercises/exercise-picker";
import { GOAL_METRICS, type GoalMetric } from "@/lib/stats/goals";
import { createGoalAction, updateGoalAction, type GoalInput } from "./actions";

export type GoalFormValue = {
  id?: string;
  title: string;
  description: string | null;
  scope: "individual" | "couple";
  metric: GoalMetric;
  exercise_id: string | null;
  exerciseName: string | null;
  target_value: number | null;
  unit: string | null;
  deadline: string | null;
};

export const emptyGoal = (scope: "individual" | "couple"): GoalFormValue => ({
  title: "", description: null, scope, metric: scope === "couple" ? "joint_sessions_month" : "weekly_sessions",
  exercise_id: null, exerciseName: null, target_value: null, unit: null, deadline: null,
});

export function GoalDialog({
  open, onOpenChange, initial, hasCouple,
}: { open: boolean; onOpenChange: (o: boolean) => void; initial: GoalFormValue; hasCouple: boolean }) {
  const [v, setV] = useState(initial);
  const [target, setTarget] = useState(initial.target_value?.toString().replace(".", ",") ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, start] = useTransition();
  const editing = !!initial.id;
  const metrics = (Object.keys(GOAL_METRICS) as GoalMetric[]).filter((m) => v.scope === "individual" || GOAL_METRICS[m].couple);
  const unit = v.metric === "custom" ? v.unit ?? "" : GOAL_METRICS[v.metric].unit;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(target.replace(",", "."));
    const input: GoalInput = {
      title: v.title, description: v.description ?? undefined, scope: v.scope, metric: v.metric,
      exercise_id: v.exercise_id, target_value: value, unit: v.unit ?? undefined, deadline: v.deadline || null,
    };
    start(async () => {
      const res = editing ? await updateGoalAction(initial.id!, input) : await createGoalAction(input);
      if (!res.ok) { toast.error(res.error); return; }
      toast.success(editing ? "Meta atualizada." : "Meta criada.");
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Editar meta" : v.scope === "couple" ? "Nova meta do casal" : "Nova meta"}</DialogTitle>
          <DialogDescription>
            {GOAL_METRICS[v.metric].auto ? "O progresso é calculado automaticamente a partir dos treinos concluídos." : "Você atualiza o progresso manualmente."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <Field label="Nome" htmlFor="goal-title">
            <Input id="goal-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} maxLength={120} required placeholder="Ex.: Treinar 4x por semana" />
          </Field>
          {!editing && hasCouple && (
            <Field label="Para quem" htmlFor="goal-scope">
              <NativeSelect id="goal-scope" value={v.scope} onChange={(e) => {
                const scope = e.target.value as "individual" | "couple";
                setV({ ...v, scope, metric: scope === "couple" && !GOAL_METRICS[v.metric].couple ? "joint_sessions_month" : v.metric });
              }}>
                <option value="individual">Só para mim</option>
                <option value="couple">Para o casal</option>
              </NativeSelect>
            </Field>
          )}
          <Field label="Como medir" htmlFor="goal-metric">
            <NativeSelect id="goal-metric" value={v.metric} onChange={(e) => setV({ ...v, metric: e.target.value as GoalMetric })}>
              {metrics.map((m) => <option key={m} value={m}>{GOAL_METRICS[m].label}</option>)}
            </NativeSelect>
          </Field>
          {v.metric === "exercise_max_load" && (
            <Field label="Exercício">
              <Button type="button" variant="secondary" className="justify-start" onClick={() => setPickerOpen(true)}>
                <Dumbbell /> {v.exerciseName ?? "Escolher exercício"}
              </Button>
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Alvo${unit ? ` (${unit})` : ""}`} htmlFor="goal-target">
              <Input id="goal-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.,]/g, ""))} required placeholder="Ex.: 4" />
            </Field>
            {v.metric === "custom" ? (
              <Field label="Unidade" htmlFor="goal-unit">
                <Input id="goal-unit" value={v.unit ?? ""} onChange={(e) => setV({ ...v, unit: e.target.value })} maxLength={20} placeholder="Ex.: km" />
              </Field>
            ) : (
              <Field label="Prazo (opcional)" htmlFor="goal-deadline">
                <Input id="goal-deadline" type="date" value={v.deadline ?? ""} onChange={(e) => setV({ ...v, deadline: e.target.value || null })} />
              </Field>
            )}
          </div>
          {v.metric === "custom" && (
            <Field label="Prazo (opcional)" htmlFor="goal-deadline">
              <Input id="goal-deadline" type="date" value={v.deadline ?? ""} onChange={(e) => setV({ ...v, deadline: e.target.value || null })} />
            </Field>
          )}
          <Field label="Observação (opcional)" htmlFor="goal-desc">
            <Textarea id="goal-desc" rows={2} value={v.description ?? ""} onChange={(e) => setV({ ...v, description: e.target.value })} maxLength={1000} />
          </Field>
          <Button type="submit" size="lg" loading={pending}>{editing ? "Salvar" : "Criar meta"}</Button>
        </form>
        <ExercisePicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          title="Exercício da meta"
          onPick={(ex) => { setV({ ...v, exercise_id: ex.id, exerciseName: ex.name }); setPickerOpen(false); }}
        />
      </DialogContent>
    </Dialog>
  );
}
