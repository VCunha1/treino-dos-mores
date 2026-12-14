"use client";
import { useState, useTransition } from "react";
import { CalendarCheck, Dumbbell, HeartHandshake, Play, Zap } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WEEKDAYS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { createJointAction, joinJointAction, startIndividualAction } from "./actions";

export type StartableDay = {
  id: string;
  name: string;
  focus: string | null;
  weekdays: number[];
  exerciseCount: number;
  planTitle: string;
  ownerLabel: string | null;
};

export function StartPicker({
  days,
  today,
  mode,
  joinSessionId,
  onJoined,
}: {
  days: StartableDay[];
  today: number;
  mode: "individual" | "joint" | "join";
  joinSessionId?: string;
  onJoined?: () => void;
}) {
  const [pending, start] = useTransition();
  const [chosen, setChosen] = useState<string | null>(null);
  const sorted = [...days].sort((a, b) => Number(b.weekdays.includes(today)) - Number(a.weekdays.includes(today)));

  function go(dayId: string | null) {
    setChosen(dayId ?? "free");
    start(async () => {
      const res =
        mode === "individual" ? await startIndividualAction(dayId) :
        mode === "joint" ? await createJointAction(dayId) :
        await joinJointAction(joinSessionId!, dayId);
      if (res && !res.ok) toast.error(res.error);
      else if (mode === "join") onJoined?.();
    });
  }

  const Icon = mode === "individual" ? Play : HeartHandshake;

  return (
    <div className="grid gap-2">
      {sorted.map((d) => {
        const isToday = d.weekdays.includes(today);
        return (
          <button
            key={d.id}
            type="button"
            disabled={pending || d.exerciseCount === 0}
            onClick={() => go(d.id)}
            className={cn(
              "flex items-center gap-3 rounded-[var(--radius-lg)] border bg-card p-4 text-left transition-colors hover:bg-card-hover disabled:opacity-50",
              isToday ? "border-primary/50" : "border-border/70",
            )}
          >
            <span className={cn("inline-flex size-11 shrink-0 items-center justify-center rounded-full", isToday ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary")}>
              {isToday ? <CalendarCheck className="size-5" /> : <Dumbbell className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-display text-lg font-semibold uppercase">{d.name}</span>
                {isToday && <Badge>Hoje</Badge>}
                {d.ownerLabel && <Badge variant="neutral">{d.ownerLabel}</Badge>}
              </span>
              <span className="block truncate text-sm text-muted">{d.planTitle}{d.focus ? ` · ${d.focus}` : ""}</span>
              <span className="block text-xs text-subtle">
                {d.exerciseCount} exercícios{d.weekdays.length ? ` · ${d.weekdays.map((w) => WEEKDAYS[w]).join(", ")}` : ""}
              </span>
            </span>
            {pending && chosen === d.id ? <span className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" /> : <Icon className="size-5 text-primary" />}
          </button>
        );
      })}
      <Button variant="secondary" size="lg" loading={pending && chosen === "free"} disabled={pending} onClick={() => go(null)}>
        <Zap /> {mode === "join" ? "Entrar sem planejamento (treino livre)" : "Treino livre (sem planejamento)"}
      </Button>
    </div>
  );
}
