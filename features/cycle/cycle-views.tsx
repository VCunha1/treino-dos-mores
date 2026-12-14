import Link from "next/link";
import { CalendarHeart, ChevronLeft, ChevronRight } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";
import {
  ENERGY_SUMMARY_LABEL, INTENSITY, PHASE_LABEL, SYMPTOMS, type DayMark, type PartnerCycleView, type SymptomKey,
} from "@/lib/cycle/cycle";
import { monthGrid, shiftMonth } from "@/lib/stats/period";
import { cn } from "@/lib/utils";
import { capitalizeFirst, formatDate } from "@/utils/format";

const WEEK_HEAD = ["S", "T", "Q", "Q", "S", "S", "D"];

/** Calendário do ciclo. A janela prevista é uma estimativa e aparece tracejada. */
export function CycleCalendar({ month, today, marks }: { month: string; today: string; marks: Record<string, DayMark> }) {
  const grid = monthGrid(month);
  const title = formatDate(`${month}-15`, { month: "long", year: "numeric" });
  const href = (m: string) => `/ciclo?mes=${m}`;
  return (
    <section className="rounded-[var(--radius-lg)] border border-border/70 bg-card p-4" aria-label={`Calendário do ciclo — ${title}`}>
      <div className="mb-3 flex items-center justify-between">
        <Link href={href(shiftMonth(month, -1))} scroll={false} className="rounded-full p-2 text-muted hover:bg-surface hover:text-foreground" aria-label="Mês anterior">
          <ChevronLeft className="size-4" />
        </Link>
        <p className="font-semibold">{capitalizeFirst(title)}</p>
        <Link href={href(shiftMonth(month, 1))} scroll={false} className="rounded-full p-2 text-muted hover:bg-surface hover:text-foreground" aria-label="Próximo mês">
          <ChevronRight className="size-4" />
        </Link>
      </div>
      <table className="w-full table-fixed text-center text-sm">
        <thead>
          <tr>{WEEK_HEAD.map((d, i) => <th key={i} className="pb-1 text-xs font-medium text-subtle">{d}</th>)}</tr>
        </thead>
        <tbody>
          {grid.map((row, i) => (
            <tr key={i}>
              {row.map((d, j) => {
                const m = d ? marks[d] : undefined;
                const desc = [m?.period && "menstruação registrada", m?.predicted && "estimativa de menstruação", m?.log && "registro de sintomas"].filter(Boolean).join(", ");
                return (
                  <td key={j} className="p-0.5">
                    {d && (
                      <span
                        className={cn(
                          "relative mx-auto flex aspect-square max-w-10 items-center justify-center rounded-full text-xs tabular-nums",
                          m?.period ? "bg-[#C2506B] font-bold text-white" : "text-muted",
                          m?.predicted && "border-2 border-dashed border-[#C2506B]/80 text-foreground",
                          d === today && !m?.period && !m?.predicted && "border border-primary/60 text-foreground",
                        )}
                        title={desc || undefined}
                      >
                        {Number(d.slice(8))}
                        {m?.log && <span aria-hidden className="absolute bottom-0.5 size-1.5 rounded-full bg-primary" />}
                        {desc && <span className="sr-only"> — {desc}</span>}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-[#C2506B]" /> Menstruação registrada</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full border-2 border-dashed border-[#C2506B]" /> Estimativa</span>
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-primary" /> Sintomas/disposição</span>
      </div>
    </section>
  );
}

/** Somente as categorias que o par autorizou (filtradas no banco a cada leitura). */
export function PartnerCycleCard({ view, partnerName }: { view: PartnerCycleView; partnerName: string }) {
  const symptoms = Object.entries(view.recent_symptoms ?? {}) as [SymptomKey, number][];
  return (
    <Card className="grid gap-3" role="region" aria-label={`Cycle Sync de ${partnerName}`}>
      <div className="flex items-center gap-2">
        <CalendarHeart className="size-5 text-[#C2506B]" />
        <CardTitle>Cycle Sync de {partnerName}</CardTitle>
      </div>
      <dl className="grid gap-2 text-sm">
        {view.shared.includes("estimated_phase") && (
          <div className="flex justify-between gap-3"><dt className="text-muted">Fase estimada</dt><dd className="text-right">{PHASE_LABEL[view.estimated_phase ?? "unknown"]}</dd></div>
        )}
        {view.shared.includes("next_period_prediction") && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Próxima menstruação</dt>
            <dd className="text-right">
              {view.prediction_reliable && view.predicted_next_start
                ? `por volta de ${formatDate(view.predicted_next_start, { day: "2-digit", month: "short" })} (± ${view.prediction_window_days ?? 2} dias)`
                : "Sem dados suficientes para estimar"}
            </dd>
          </div>
        )}
        {view.shared.includes("energy_summary") && (
          <div className="flex justify-between gap-3"><dt className="text-muted">Disposição</dt><dd>{view.energy_summary ? ENERGY_SUMMARY_LABEL[view.energy_summary] : "Sem registro recente"}</dd></div>
        )}
        {view.shared.includes("symptoms") && (
          <div className="grid gap-1">
            <dt className="text-muted">Sintomas (últimos 3 dias)</dt>
            <dd>
              {symptoms.length === 0 ? "Nenhum registrado" : (
                <ul className="flex flex-wrap gap-1.5">
                  {symptoms.map(([k, i]) => (
                    <li key={k} className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs">
                      {SYMPTOMS[k] ?? k} · {INTENSITY[i as 1 | 2 | 3]?.toLowerCase()}
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </div>
        )}
      </dl>
      <p className="text-xs text-subtle">Compartilhado por {partnerName}, que pode revogar a qualquer momento. Previsões são estimativas.</p>
    </Card>
  );
}
