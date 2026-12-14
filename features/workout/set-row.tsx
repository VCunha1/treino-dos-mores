"use client";
import { useState } from "react";
import { Check, CloudOff } from "lucide-react";
import { cn } from "@/lib/utils";

export type SetValue = { reps: number | null; load_kg: number | null; completed: boolean; pending?: boolean };

function parseNum(v: string, max: number) {
  if (v.trim() === "") return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined;
}

/** Linha de série: carga, repetições e botão grande de concluir (uso com uma mão). */
export function SetRow({
  number,
  value,
  placeholderReps,
  placeholderLoad,
  disabled,
  onSave,
}: {
  number: number;
  value: SetValue | undefined;
  placeholderReps: string;
  placeholderLoad: number | null;
  disabled?: boolean;
  onSave: (v: SetValue) => void;
}) {
  const [load, setLoad] = useState(value?.load_kg?.toString() ?? placeholderLoad?.toString() ?? "");
  const [reps, setReps] = useState(value?.reps?.toString() ?? "");
  const [error, setError] = useState(false);
  const completed = value?.completed ?? false;

  function commit(nextCompleted: boolean) {
    const l = parseNum(load, 1000);
    const r = parseNum(reps === "" && nextCompleted ? placeholderReps.split("–").pop() ?? "" : reps, 500);
    if (l === undefined || r === undefined) {
      setError(true);
      return;
    }
    setError(false);
    if (reps === "" && r !== null) setReps(String(r));
    onSave({ reps: r, load_kg: l, completed: nextCompleted });
  }

  return (
    <div className={cn("grid grid-cols-[2rem_1fr_1fr_3.5rem] items-center gap-2 rounded-[var(--radius-md)] px-1 py-1 transition-colors", completed && "bg-success/8")}>
      <span className={cn("text-center font-display text-lg font-semibold", completed ? "text-success" : "text-subtle")}>{number}</span>
      <label className="relative">
        <span className="sr-only">Carga da série {number} em kg</span>
        <input
          inputMode="decimal"
          value={load}
          disabled={disabled}
          onChange={(e) => setLoad(e.target.value)}
          onBlur={() => completed && commit(true)}
          placeholder={placeholderLoad?.toString() ?? "kg"}
          aria-invalid={error}
          className="h-12 w-full rounded-[var(--radius-md)] border border-border bg-input pr-8 text-center text-lg font-semibold tabular-nums focus:border-primary/70 focus:outline-none aria-[invalid=true]:border-danger"
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-subtle">kg</span>
      </label>
      <label className="relative">
        <span className="sr-only">Repetições da série {number}</span>
        <input
          inputMode="numeric"
          value={reps}
          disabled={disabled}
          onChange={(e) => setReps(e.target.value)}
          onBlur={() => completed && commit(true)}
          placeholder={placeholderReps}
          aria-invalid={error}
          className="h-12 w-full rounded-[var(--radius-md)] border border-border bg-input pr-9 text-center text-lg font-semibold tabular-nums focus:border-primary/70 focus:outline-none aria-[invalid=true]:border-danger"
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-subtle">reps</span>
      </label>
      <button
        type="button"
        disabled={disabled}
        onClick={() => commit(!completed)}
        aria-pressed={completed}
        aria-label={completed ? `Desmarcar série ${number}` : `Concluir série ${number}`}
        className={cn(
          "relative flex h-12 items-center justify-center rounded-[var(--radius-md)] border transition-all active:scale-95 disabled:opacity-50",
          completed ? "border-success bg-success text-background" : "border-primary/60 bg-primary/10 text-primary hover:bg-primary/20",
        )}
      >
        <Check className="size-6" strokeWidth={3} />
        {value?.pending && <CloudOff className="absolute -right-1 -top-1 size-3.5 rounded-full bg-background text-warning" aria-label="Aguardando envio" />}
      </button>
    </div>
  );
}
