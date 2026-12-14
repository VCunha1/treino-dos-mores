import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SPLIT_LABELS, WEEKDAYS } from "@/lib/constants";
import type { PlanSummary } from "@/services/plans";

export function PlanCard({ plan }: { plan: PlanSummary }) {
  const exerciseCount = plan.workout_plan_days.reduce((n, d) => n + (d.workout_plan_exercises[0]?.count ?? 0), 0);
  const weekdays = [...new Set(plan.workout_plan_days.flatMap((d) => d.weekdays))].sort();
  return (
    <Link
      href={`/planejamento/${plan.id}`}
      className="group flex items-center gap-4 rounded-[var(--radius-lg)] border border-border/70 bg-card p-4 transition-colors hover:bg-card-hover"
    >
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <h3 className="truncate font-display text-lg font-semibold uppercase tracking-wide">{plan.title}</h3>
          <Badge variant="neutral">{SPLIT_LABELS[plan.split_type] ?? plan.split_type}</Badge>
          {plan.status === "archived" && <Badge variant="warning">Arquivado</Badge>}
        </div>
        <p className="text-sm text-muted">
          {plan.workout_plan_days.length} {plan.workout_plan_days.length === 1 ? "dia" : "dias"} · {exerciseCount} exercícios
        </p>
        {weekdays.length > 0 && (
          <p className="mt-1 flex items-center gap-1 text-xs text-subtle">
            <CalendarDays className="size-3.5" /> {weekdays.map((w) => WEEKDAYS[w]).join(" · ")}
          </p>
        )}
      </div>
      <ChevronRight className="size-5 text-subtle transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
