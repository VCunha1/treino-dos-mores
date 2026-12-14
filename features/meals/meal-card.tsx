"use client";
import { useTransition } from "react";
import { Eye, EyeOff, Flame, Lock, MoreVertical, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MEAL_TYPES } from "@/lib/ai/meal";
import type { MealView } from "@/services/meals";
import { firstName, formatTime } from "@/utils/format";
import { analyzeMealAction, deleteMealAction, updateMealAction } from "./actions";

const g = (v: number | null) => (v === null ? "—" : `${Math.round(v)} g`);

export function MealCard({ meal, partnerName, aiReady }: { meal: MealView; partnerName: string | null; aiReady: boolean }) {
  const [pending, start] = useTransition();
  const name = firstName(meal.authorName) || "Seu par";

  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    start(async () => {
      try {
        const res = await fn();
        if (!res.ok) toast.error(res.error);
        else if (res.message) toast.success(res.message);
      } catch {
        toast.error("A conexão caiu. Tente novamente.");
      }
    });
  }

  return (
    <article className="overflow-hidden rounded-[var(--radius-lg)] border border-border/70 bg-card" aria-label={`${MEAL_TYPES[meal.mealType]} de ${name}`}>
      <header className="flex items-center gap-3 p-3">
        <Avatar name={meal.authorName} url={meal.authorAvatar} size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{meal.mine ? "Você" : name}</p>
          <p className="text-xs text-muted">{MEAL_TYPES[meal.mealType]} · {formatTime(meal.eatenAt)}</p>
        </div>
        {meal.mine && meal.visibility === "private" && <Badge variant="neutral"><Lock /> Só você</Badge>}
        {meal.mine && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Opções da refeição" disabled={pending}><MoreVertical /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {partnerName && (
                <DropdownMenuItem onSelect={() => run(() => updateMealAction(meal.id, { visibility: meal.visibility === "couple" ? "private" : "couple" }))}>
                  {meal.visibility === "couple" ? <><EyeOff /> Esconder de {partnerName}</> : <><Eye /> Mostrar para {partnerName}</>}
                </DropdownMenuItem>
              )}
              {aiReady && meal.aiStatus === "done" && (
                <DropdownMenuItem onSelect={() => run(() => analyzeMealAction(meal.id))}><RefreshCw /> Analisar de novo</DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      {meal.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL assinada temporária do Storage privado
        <img src={meal.photoUrl} alt={meal.description ?? `Foto: ${MEAL_TYPES[meal.mealType]}`} loading="lazy" className="aspect-[4/3] w-full bg-surface object-cover" />
      ) : (
        <div className="grid aspect-[4/3] w-full place-items-center bg-surface text-sm text-muted">Foto indisponível</div>
      )}

      <div className="grid gap-3 p-4">
        {meal.note && <p className="text-sm text-muted">“{meal.note}”</p>}

        {meal.aiStatus === "done" && meal.isFood !== false && (
          <>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 font-display text-3xl font-semibold text-primary">
                  <Flame className="size-6" /> {meal.kcal ?? 0} <span className="text-base font-medium text-muted">kcal</span>
                </p>
                {meal.kcalMin !== null && meal.kcalMax !== null && meal.kcalMax > meal.kcalMin && (
                  <p className="text-xs text-subtle">entre {meal.kcalMin} e {meal.kcalMax} kcal</p>
                )}
              </div>
              <dl className="grid grid-cols-3 gap-3 text-center text-xs">
                <div><dt className="text-subtle">Prot.</dt><dd className="font-semibold">{g(meal.protein)}</dd></div>
                <div><dt className="text-subtle">Carb.</dt><dd className="font-semibold">{g(meal.carbs)}</dd></div>
                <div><dt className="text-subtle">Gord.</dt><dd className="font-semibold">{g(meal.fat)}</dd></div>
              </dl>
            </div>
            {meal.description && <p className="text-sm">{meal.description}</p>}
            {meal.items.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer text-xs font-medium text-muted">Ver itens ({meal.items.length})</summary>
                <ul className="mt-2 grid gap-1">
                  {meal.items.map((it, i) => (
                    <li key={i} className="flex justify-between gap-3 text-muted">
                      <span>{it.name} <span className="text-subtle">· {it.portion}</span></span>
                      <span className="shrink-0">{it.calories_kcal} kcal</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}

        {meal.aiStatus === "done" && meal.comment && (
          <p className="flex gap-2 rounded-[var(--radius-md)] border border-primary/30 bg-primary/10 p-3 text-sm">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{meal.comment}</span>
          </p>
        )}

        {meal.aiStatus !== "done" && (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-border p-3 text-sm text-muted">
            <span>{meal.aiStatus === "failed" ? "A análise não deu certo." : aiReady ? "Ainda sem análise." : "Análise por IA indisponível."}</span>
            {meal.mine && aiReady && (
              <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => analyzeMealAction(meal.id))}>
                <Sparkles /> Analisar
              </Button>
            )}
          </div>
        )}

        {meal.mine && (
          <ConfirmDialog
            trigger={<Button variant="ghost" size="sm" className="justify-self-end text-muted" disabled={pending}><Trash2 /> Apagar</Button>}
            title="Apagar refeição?"
            description="A foto e a análise serão apagadas definitivamente."
            confirmLabel="Apagar"
            onConfirm={() => run(() => deleteMealAction(meal.id))}
          />
        )}
      </div>
    </article>
  );
}
