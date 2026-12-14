import Link from "next/link";
import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { PERIODS, monthGrid, shiftMonth, type PeriodKey } from "@/lib/stats/period";
import { capitalizeFirst, formatDate, formatPercent } from "@/utils/format";

/** Filtro de período (links: funciona sem JS e mantém a URL compartilhável). */
export function PeriodFilter({ current, basePath, extra = {} }: { current: PeriodKey; basePath: string; extra?: Record<string, string> }) {
  return (
    <nav aria-label="Período" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {(Object.keys(PERIODS) as PeriodKey[]).map((k) => {
        const qs = new URLSearchParams({ ...extra, periodo: k });
        const active = k === current;
        return (
          <Link
            key={k}
            href={`${basePath}?${qs}`}
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
              active ? "border-primary bg-primary/15 text-primary" : "border-border text-muted hover:text-foreground",
            )}
          >
            {PERIODS[k].label}
          </Link>
        );
      })}
    </nav>
  );
}

export function LinkTabs({ tabs, current }: { tabs: { key: string; label: string; href: string }[]; current: string }) {
  return (
    <nav aria-label="Seções" className="mb-4 inline-flex w-full gap-1 rounded-[var(--radius-md)] bg-surface p-1">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          scroll={false}
          aria-current={t.key === current ? "page" : undefined}
          className={cn(
            "flex-1 rounded-[var(--radius-sm)] px-3 py-2 text-center text-sm font-semibold transition-colors",
            t.key === current ? "bg-card text-primary" : "text-muted hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Variação percentual vs período anterior. Subir é bom para treinos e volume. */
export function Delta({ value, label = "vs período anterior" }: { value: number | null; label?: string }) {
  if (value === null) return <p className="text-xs text-subtle">Sem base para comparar</p>;
  const up = value > 0;
  const flat = value === 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <p className={cn("flex items-center gap-1 text-xs", flat ? "text-muted" : up ? "text-success" : "text-warning")}>
      {!flat && <Icon className="size-3.5" aria-hidden />}
      <span className="font-semibold">{formatPercent(value)}</span>
      <span className="text-subtle">{label}</span>
    </p>
  );
}

export function StatTile({ label, value, icon: Icon, children }: { label: string; value: string; icon?: LucideIcon; children?: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-border/70 bg-card p-4">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
        {Icon && <Icon className="size-3.5 text-primary" aria-hidden />}
        {label}
      </p>
      <p className="mt-1 font-display text-3xl font-bold leading-tight">{value}</p>
      {children}
    </div>
  );
}

const WEEK_HEAD = ["S", "T", "Q", "Q", "S", "S", "D"];

/** Calendário mensal de treinos (navegação por mês via URL). */
export function TrainingCalendar({
  month, days, today, hrefFor,
}: { month: string; days: Record<string, { count: number; joint: boolean }>; today: string; hrefFor: (month: string) => string }) {
  const grid = monthGrid(month);
  const total = Object.values(days).reduce((n, d) => n + d.count, 0);
  const title = formatDate(`${month}-15`, { month: "long", year: "numeric" });
  const isCurrent = month >= today.slice(0, 7);
  return (
    <section className="rounded-[var(--radius-lg)] border border-border/70 bg-card p-4" aria-label={`Calendário de ${title}`}>
      <div className="mb-3 flex items-center justify-between">
        <Link href={hrefFor(shiftMonth(month, -1))} scroll={false} className="rounded-full p-2 text-muted hover:bg-surface hover:text-foreground" aria-label="Mês anterior">
          <ChevronLeft className="size-4" />
        </Link>
        <div className="text-center">
          <p className="font-semibold">{capitalizeFirst(title)}</p>
          <p className="text-xs text-muted">{total} {total === 1 ? "treino" : "treinos"}</p>
        </div>
        {isCurrent ? <span className="size-8" /> : (
          <Link href={hrefFor(shiftMonth(month, 1))} scroll={false} className="rounded-full p-2 text-muted hover:bg-surface hover:text-foreground" aria-label="Próximo mês">
            <ChevronRight className="size-4" />
          </Link>
        )}
      </div>
      <table className="w-full table-fixed text-center text-sm">
        <thead>
          <tr>{WEEK_HEAD.map((d, i) => <th key={i} className="pb-1 text-xs font-medium text-subtle">{d}</th>)}</tr>
        </thead>
        <tbody>
          {grid.map((row, i) => (
            <tr key={i}>
              {row.map((d, j) => {
                const info = d ? days[d] : undefined;
                return (
                  <td key={j} className="p-0.5">
                    {d && (
                      <span
                        className={cn(
                          "mx-auto flex aspect-square max-w-10 items-center justify-center rounded-full text-xs tabular-nums",
                          info ? "bg-primary font-bold text-primary-foreground" : "text-muted",
                          info?.joint && "ring-2 ring-[#3D8BD9] ring-offset-2 ring-offset-card",
                          d === today && !info && "border border-primary/60 text-foreground",
                        )}
                        title={info ? `${info.count} treino(s)${info.joint ? ", incluindo treino juntos" : ""}` : undefined}
                      >
                        {Number(d.slice(8))}
                        {info && <span className="sr-only"> — treinou{info.joint ? " (juntos)" : ""}</span>}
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
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-primary" /> Treinou</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-primary ring-2 ring-[#3D8BD9] ring-offset-1 ring-offset-card" /> Treinou juntos</span>
      </div>
    </section>
  );
}

export function bucketLabel(key: string, bucket: "week" | "month") {
  return bucket === "week"
    ? formatDate(key, { day: "2-digit", month: "short" }).replace(".", "")
    : formatDate(`${key}-15`, { month: "short", year: "2-digit" }).replace(".", "");
}
