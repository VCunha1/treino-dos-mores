"use client";
import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { MUSCLE_GROUPS, MUSCLE_LABELS, type MuscleGroup } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { normalize } from "@/utils/text";
import type { Exercise } from "./types";
import { useExercises } from "./use-exercises";

export function filterExercises(list: Exercise[], query: string, muscle: MuscleGroup | null) {
  const q = normalize(query);
  return list.filter(
    (e) =>
      (!muscle || e.primary_muscle === muscle || e.secondary_muscles.includes(muscle)) &&
      (!q || normalize(e.name).includes(q) || normalize(e.equipment ?? "").includes(q)),
  );
}

export function MuscleFilter({ value, onChange }: { value: MuscleGroup | null; onChange: (m: MuscleGroup | null) => void }) {
  return (
    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {[null, ...MUSCLE_GROUPS].map((m) => (
        <button
          key={m ?? "all"}
          type="button"
          onClick={() => onChange(m)}
          className={cn(
            "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
            value === m ? "border-primary bg-primary/15 text-primary" : "border-border text-muted",
          )}
        >
          {m ? MUSCLE_LABELS[m] : "Todos"}
        </button>
      ))}
    </div>
  );
}

export function ExercisePicker({
  open,
  onOpenChange,
  onPick,
  title = "Adicionar exercício",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPick: (exercise: Exercise) => void;
  title?: string;
}) {
  const { exercises, error } = useExercises();
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const filtered = useMemo(() => (exercises ? filterExercises(exercises, query, muscle) : []), [exercises, query, muscle]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Biblioteca do app, seus exercícios personalizados e os do seu par.</DialogDescription>
        </DialogHeader>
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar exercício ou equipamento" className="pl-9" autoFocus />
        </div>
        <MuscleFilter value={muscle} onChange={setMuscle} />
        <ul className="mt-3 grid max-h-[50dvh] gap-1.5 overflow-y-auto">
          {error && <li className="text-sm text-danger">{error}</li>}
          {!exercises && !error && [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}
          {exercises && filtered.length === 0 && <li className="py-6 text-center text-sm text-muted">Nenhum exercício encontrado.</li>}
          {filtered.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(e);
                  onOpenChange(false);
                }}
                className="flex w-full items-center gap-3 rounded-[var(--radius-md)] bg-card px-3 py-2.5 text-left transition-colors hover:bg-card-hover"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.name}</span>
                  <span className="block truncate text-xs text-subtle">
                    {MUSCLE_LABELS[e.primary_muscle]}
                    {e.equipment ? ` · ${e.equipment}` : ""}
                  </span>
                </span>
                {e.owner_id && <Badge variant="neutral">Personalizado</Badge>}
                <Plus className="size-5 text-primary" />
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
