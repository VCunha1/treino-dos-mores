"use client";
import { useState, useTransition } from "react";
import { Archive, CalendarClock, Check, MoreVertical, Pencil, Plus, RotateCcw, Target, Trash2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/states";
import { GOAL_METRICS, type GoalMetric } from "@/lib/stats/goals";
import { cn } from "@/lib/utils";
import { formatDate } from "@/utils/format";
import { deleteGoalAction, setGoalProgressAction, setGoalStatusAction } from "./actions";
import { emptyGoal, GoalDialog, type GoalFormValue } from "./goal-form";

export type GoalCardData = {
  id: string;
  title: string;
  description: string | null;
  scope: "individual" | "couple";
  metric: GoalMetric;
  exercise_id: string | null;
  exerciseName: string | null;
  target_value: number;
  manual_progress: number | null;
  unit: string | null;
  deadline: string | null;
  status: string;
  achieved_at: string | null;
  editable: boolean;
  progress: { current: number; target: number; percent: number; reached: boolean; unit: string };
};

function fmt(n: number) {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

export function GoalsSection({
  title, description, goals, scope, hasCouple, canCreate = true, emptyText,
}: {
  title: string; description?: string; goals: GoalCardData[]; scope: "individual" | "couple"; hasCouple: boolean; canCreate?: boolean; emptyText: string;
}) {
  const [dialog, setDialog] = useState<GoalFormValue | null>(null);
  const active = goals.filter((g) => g.status !== "archived");
  const archived = goals.filter((g) => g.status === "archived");
  return (
    <section className="grid gap-3" aria-label={title}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold uppercase">{title}</h2>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
        {canCreate && <Button size="sm" onClick={() => setDialog(emptyGoal(scope))}><Plus /> Nova</Button>}
      </div>
      {active.length === 0 ? (
        <EmptyState icon={Target} title="Nenhuma meta ativa" description={emptyText} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {active.map((g) => <GoalCard key={g.id} goal={g} onEdit={() => setDialog({ ...g })} />)}
        </div>
      )}
      {archived.length > 0 && (
        <details>
          <summary className="cursor-pointer py-1 text-sm font-semibold text-muted">Arquivadas ({archived.length})</summary>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {archived.map((g) => <GoalCard key={g.id} goal={g} onEdit={() => setDialog({ ...g })} />)}
          </div>
        </details>
      )}
      {dialog && <GoalDialog key={dialog.id ?? "new"} open onOpenChange={(o) => !o && setDialog(null)} initial={dialog} hasCouple={hasCouple} />}
    </section>
  );
}

function GoalCard({ goal: g, onEdit }: { goal: GoalCardData; onEdit: () => void }) {
  const [pending, start] = useTransition();
  const [manual, setManual] = useState(g.manual_progress?.toString().replace(".", ",") ?? "");
  const achieved = g.status === "achieved";
  const archived = g.status === "archived";

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, success?: string) {
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else if (success) toast.success(success);
    });
  }

  return (
    <Card className={cn("grid gap-3", achieved && "border-success/40", archived && "opacity-70")}>
      <div className="flex items-start gap-3">
        <span className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-full", achieved ? "bg-success/15 text-success" : "bg-primary/15 text-primary")}>
          {achieved ? <Trophy className="size-5" /> : <Target className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{g.title}</p>
          <p className="text-xs text-muted">
            {GOAL_METRICS[g.metric].label}{g.exerciseName ? ` · ${g.exerciseName}` : ""}
          </p>
        </div>
        {g.editable && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Ações da meta ${g.title}`} disabled={pending}><MoreVertical /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}><Pencil /> Editar</DropdownMenuItem>
              {!achieved && !archived && <DropdownMenuItem onSelect={() => run(() => setGoalStatusAction(g.id, "achieved"), "Meta concluída! 🏆")}><Check /> Marcar como concluída</DropdownMenuItem>}
              {archived || achieved
                ? <DropdownMenuItem onSelect={() => run(() => setGoalStatusAction(g.id, "active"), "Meta reativada.")}><RotateCcw /> Reativar</DropdownMenuItem>
                : <DropdownMenuItem onSelect={() => run(() => setGoalStatusAction(g.id, "archived"), "Meta arquivada.")}><Archive /> Arquivar</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <p className="font-display text-2xl font-bold">
            {fmt(g.progress.current)} <span className="text-base font-medium text-muted">/ {fmt(g.progress.target)} {g.progress.unit}</span>
          </p>
          <span className="text-sm font-semibold text-muted">{g.progress.percent}%</span>
        </div>
        <ProgressBar value={g.progress.percent} tone={g.progress.reached || achieved ? "success" : "primary"} />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        {g.progress.reached && !achieved && <Badge variant="success"><Check /> Alvo atingido</Badge>}
        {achieved && <Badge variant="success">Concluída{g.achieved_at ? ` em ${formatDate(g.achieved_at)}` : ""}</Badge>}
        {archived && <Badge variant="neutral">Arquivada</Badge>}
        {g.deadline && <span className="flex items-center gap-1 text-subtle"><CalendarClock className="size-3.5" /> até {formatDate(g.deadline)}</span>}
        {GOAL_METRICS[g.metric].auto && <span className="text-subtle">· atualizado pelos treinos</span>}
      </div>

      {g.description && <p className="text-sm text-muted">{g.description}</p>}

      {g.metric === "custom" && g.editable && !archived && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = Number(manual.replace(",", "."));
            if (!Number.isFinite(v) || v < 0) { toast.error("Valor inválido."); return; }
            run(() => setGoalProgressAction(g.id, v), "Progresso atualizado.");
          }}
        >
          <Input inputMode="decimal" value={manual} onChange={(e) => setManual(e.target.value.replace(/[^\d.,]/g, ""))} aria-label={`Progresso atual de ${g.title}`} placeholder="Progresso atual" />
          <Button type="submit" variant="secondary" loading={pending}>Atualizar</Button>
        </form>
      )}

      {g.editable && (archived || achieved) && (
        <ConfirmDialog
          trigger={<Button variant="ghost" size="sm" className="justify-self-start text-danger" disabled={pending}><Trash2 /> Excluir</Button>}
          title="Excluir meta?"
          description={`“${g.title}” será excluída permanentemente.`}
          confirmLabel="Excluir"
          onConfirm={() => run(() => deleteGoalAction(g.id), "Meta excluída.")}
        />
      )}
    </Card>
  );
}
