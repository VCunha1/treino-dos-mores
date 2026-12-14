import type { Metadata } from "next";
import Link from "next/link";
import { Flame, Utensils } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState, Notice } from "@/components/ui/states";
import { MealCard } from "@/features/meals/meal-card";
import { MealComposer } from "@/features/meals/meal-composer";
import { cn } from "@/lib/utils";
import { addDays } from "@/lib/stats/metrics";
import { getMealsPage, MEAL_DAYS, type MealView } from "@/services/meals";
import { capitalizeFirst, firstName, formatDateLong } from "@/utils/format";

export const metadata: Metadata = { title: "Refeições" };

// A análise da foto pela IA roda dentro da ação desta página.
export const maxDuration = 300;

type Filter = "todos" | "eu" | "par";

export default async function Page({ searchParams }: PageProps<"/refeicoes">) {
  const sp = await searchParams;
  const filter: Filter = sp.quem === "eu" || sp.quem === "par" ? sp.quem : "todos";
  const d = await getMealsPage();
  const partnerName = d.partner ? firstName(d.partner.displayName) || "seu par" : null;

  const visible = d.meals.filter((m) => filter === "todos" || (filter === "eu" ? m.mine : !m.mine));
  const byDay = new Map<string, MealView[]>();
  for (const m of visible) byDay.set(m.day, [...(byDay.get(m.day) ?? []), m]);
  const yesterday = addDays(d.today, -1);
  const dayLabel = (day: string) =>
    day === d.today ? "Hoje" : day === yesterday ? "Ontem" : capitalizeFirst(formatDateLong(`${day}T12:00:00-03:00`));

  const filters: { key: Filter; label: string }[] = [
    { key: "todos", label: "Todas" },
    { key: "eu", label: "Minhas" },
    ...(partnerName ? [{ key: "par" as const, label: `De ${partnerName}` }] : []),
  ];

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <PageHeader
        className="mb-0"
        eyebrow="Diário do casal"
        title="Refeições"
        description="Foto do prato, estimativa de calorias e um comentário da IA para descontrair."
      />

      {!d.ai.configured && (
        <Notice tone="warning">
          <strong>Análise por IA indisponível.</strong> {d.ai.reason} Você ainda pode registrar as refeições com foto.
        </Notice>
      )}

      <section aria-label="Resumo de hoje" className={cn("grid gap-3", d.totals.partner && "grid-cols-2")}>
        <TodayTile name="Você" avatar={d.viewer.avatarUrl} fullName={d.viewer.displayName} kcal={d.totals.me.kcal} count={d.totals.me.count} />
        {d.totals.partner && d.partner && (
          <TodayTile name={partnerName ?? ""} avatar={d.partner.avatarUrl} fullName={d.partner.displayName} kcal={d.totals.partner.kcal} count={d.totals.partner.count} />
        )}
      </section>

      <MealComposer userId={d.viewer.id} partnerName={partnerName} aiReady={d.ai.configured} />

      {filters.length > 1 && (
        <nav aria-label="Filtrar refeições" className="flex gap-2">
          {filters.map((f) => (
            <Link
              key={f.key}
              href={f.key === "todos" ? "/refeicoes" : `/refeicoes?quem=${f.key}`}
              scroll={false}
              aria-current={filter === f.key ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm font-medium transition-colors",
                filter === f.key ? "border-primary bg-primary/15 text-primary" : "border-border bg-surface text-muted hover:text-foreground",
              )}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon={Utensils}
          title="Nenhuma refeição ainda"
          description={filter === "par" ? `${partnerName} ainda não compartilhou refeições nos últimos ${MEAL_DAYS} dias.` : "Registre o próximo prato e veja o que a IA tem a dizer sobre ele."}
        />
      ) : (
        [...byDay.entries()].map(([day, meals]) => (
          <section key={day} aria-label={dayLabel(day)} className="grid gap-3">
            <h2 className="flex items-baseline justify-between text-sm font-semibold uppercase tracking-wider text-muted">
              {dayLabel(day)}
              <span className="text-xs font-normal normal-case tracking-normal text-subtle">
                {meals.filter((m) => m.aiStatus === "done").reduce((s, m) => s + (m.kcal ?? 0), 0)} kcal
              </span>
            </h2>
            {meals.map((m) => <MealCard key={m.id} meal={m} partnerName={partnerName} aiReady={d.ai.configured} />)}
          </section>
        ))
      )}

      <p className="text-xs text-subtle">
        Estimativas aproximadas feitas a partir da foto. Não substituem a orientação de um nutricionista.
        Mostramos os últimos {MEAL_DAYS} dias.
      </p>
    </div>
  );
}

function TodayTile({ name, fullName, avatar, kcal, count }: { name: string; fullName: string; avatar: string | null; kcal: number; count: number }) {
  return (
    <div className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-border/70 bg-card p-3">
      <Avatar name={fullName} url={avatar} size={36} />
      <div className="min-w-0">
        <p className="truncate text-xs text-muted">{name} · hoje</p>
        <p className="flex items-center gap-1 font-display text-xl font-semibold"><Flame className="size-4 text-primary" />{kcal} <span className="text-xs font-normal text-muted">kcal</span></p>
        <p className="text-[0.7rem] text-subtle">{count} {count === 1 ? "refeição" : "refeições"}</p>
      </div>
    </div>
  );
}
