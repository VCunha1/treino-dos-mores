"use client";
import { useMemo, useState } from "react";
import { Dumbbell, Pencil, Plus, Search, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { MUSCLE_LABELS, type MuscleGroup } from "@/lib/constants";
import { getBrowserClient } from "@/lib/supabase/client";
import { friendlyError } from "@/utils/errors";
import { ExerciseForm } from "./exercise-form";
import { filterExercises, MuscleFilter } from "./exercise-picker";
import type { Exercise } from "./types";
import { useExercises } from "./use-exercises";

export function ExerciseLibrary({ userId }: { userId: string }) {
  const { exercises, error, reload } = useExercises();
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [selected, setSelected] = useState<Exercise | null>(null);
  const [editing, setEditing] = useState<Exercise | "new" | null>(null);

  const filtered = useMemo(
    () => (exercises ? filterExercises(exercises, query, muscle).filter((e) => !onlyCustom || e.owner_id) : []),
    [exercises, query, muscle, onlyCustom],
  );

  if (error) return <ErrorState description={error} action={<Button onClick={reload}>Tentar novamente</Button>} />;

  return (
    <div className="grid gap-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar" className="pl-9" aria-label="Buscar exercício" />
        </div>
        <Button onClick={() => setEditing("new")}><Plus /> Novo</Button>
      </div>
      <MuscleFilter value={muscle} onChange={setMuscle} />
      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={onlyCustom} onChange={(e) => setOnlyCustom(e.target.checked)} className="size-4 accent-[#E5AE36]" />
        Somente personalizados
      </label>

      {!exercises ? (
        <div className="grid gap-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Dumbbell} title="Nenhum exercício" description="Ajuste os filtros ou crie um exercício personalizado." />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {filtered.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => setSelected(e)}
                className="flex w-full items-center gap-3 rounded-[var(--radius-lg)] border border-border/70 bg-card p-3.5 text-left transition-colors hover:bg-card-hover"
              >
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><Dumbbell className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.name}</span>
                  <span className="block truncate text-xs text-subtle">{MUSCLE_LABELS[e.primary_muscle]}{e.equipment ? ` · ${e.equipment}` : ""}</span>
                </span>
                {e.owner_id && <Badge variant="neutral">{e.owner_id === userId ? "Meu" : "Do par"}</Badge>}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent>
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.name}</DialogTitle>
                <DialogDescription>
                  {MUSCLE_LABELS[selected.primary_muscle]}
                  {selected.secondary_muscles.length > 0 && ` · ${selected.secondary_muscles.map((m) => MUSCLE_LABELS[m]).join(", ")}`}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 text-sm">
                {selected.equipment && <p><span className="text-muted">Equipamento:</span> {selected.equipment}</p>}
                {selected.description && <p>{selected.description}</p>}
                {selected.instructions && (
                  <div><p className="mb-1 font-semibold text-primary">Execução</p><p className="whitespace-pre-line text-muted">{selected.instructions}</p></div>
                )}
                {selected.safety_notes && (
                  <div className="flex gap-2 rounded-[var(--radius-md)] border border-warning/30 bg-warning/10 p-3 text-[#e8b26a]">
                    <ShieldAlert className="size-4 shrink-0" /> <p>{selected.safety_notes}</p>
                  </div>
                )}
                {selected.media_url && (
                  <a href={selected.media_url} target="_blank" rel="noopener noreferrer" className="text-primary underline">Ver demonstração</a>
                )}
                {selected.owner_id === userId && (
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => { setEditing(selected); setSelected(null); }}><Pencil /> Editar</Button>
                    <ConfirmDialog
                      trigger={<Button variant="danger"><Trash2 /> Excluir</Button>}
                      title="Excluir exercício?"
                      description="Exercícios usados em planejamentos ou no histórico não podem ser excluídos."
                      confirmLabel="Excluir"
                      onConfirm={async () => {
                        const { error: err } = await getBrowserClient().from("exercises").delete().eq("id", selected.id);
                        if (err) {
                          toast.error(err.code === "23503" ? "Este exercício está em uso em um planejamento ou treino." : friendlyError(err));
                          return;
                        }
                        toast.success("Exercício excluído.");
                        setSelected(null);
                        void reload();
                      }}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing === "new" ? "Novo exercício" : "Editar exercício"}</DialogTitle></DialogHeader>
          {editing && (
            <ExerciseForm
              userId={userId}
              initial={editing === "new" ? undefined : editing}
              onSaved={() => { setEditing(null); void reload(); }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
