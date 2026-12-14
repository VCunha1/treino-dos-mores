import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity, Bot, CalendarHeart, ChartLine, Check, ChevronRight, Dumbbell, Flame, HeartHandshake,
  ListChecks, PlayCircle, UserPlus,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { PartnerCycleCard } from "@/features/cycle/cycle-views";
import { StartPicker } from "@/features/workout/start-picker";
import { cn } from "@/lib/utils";
import { getPartnerCycleView } from "@/services/cycle";
import { getDashboard, greeting } from "@/services/dashboard";
import { capitalizeFirst, firstName, formatDate, formatDateLong, formatRelative } from "@/utils/format";

export const metadata: Metadata = { title: "Início" };

const WEEK_LETTERS = ["S", "T", "Q", "Q", "S", "S", "D"];

export default async function Page() {
  const [d, partnerCycle] = await Promise.all([getDashboard(), getPartnerCycleView()]);
  const partner = d.viewer.couple?.partner ?? null;
  const name = firstName(d.viewer.displayName);

  return (
    <div className="mx-auto grid max-w-3xl gap-4">
      <header className="animate-fade-in">
        <p className="text-sm text-muted">{capitalizeFirst(formatDateLong(d.today))}</p>
        <h1 className="font-display text-3xl font-bold uppercase tracking-wide sm:text-4xl">
          {greeting()}{name ? `, ${name}` : ""}
        </h1>
      </header>

      {d.active?.workout_sessions && (
        <Card className="animate-slide-up border-primary/60 bg-primary/10">
          <p className="flex items-center gap-2 font-semibold"><PlayCircle className="size-5 text-primary" /> Treino em andamento</p>
          <p className="mb-3 truncate text-sm text-muted">{d.active.workout_sessions.title}</p>
          <Button asChild size="lg" className="w-full">
            <Link href={d.active.workout_sessions.kind === "joint" ? `/juntos/${d.active.session_id}` : `/treino/${d.active.session_id}`}>Continuar treino</Link>
          </Button>
        </Card>
      )}

      {d.invites.map((i) => (
        <Card key={i.session_id} className="animate-slide-up border-primary/50 bg-primary/5">
          <p className="flex items-center gap-2 font-semibold"><HeartHandshake className="size-5 text-primary" /> {partner ? firstName(partner.displayName) : "Seu par"} te chamou para treinar junto</p>
          <p className="mb-3 truncate text-sm text-muted">{i.workout_sessions.title}</p>
          <Button asChild size="lg" className="w-full"><Link href={`/juntos/${i.session_id}`}>Ver convite</Link></Button>
        </Card>
      ))}

      {/* Treino do dia */}
      {!d.active && (
        <section aria-labelledby="hoje">
          <h2 id="hoje" className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted">Treino de hoje</h2>
          {d.todayDays.length > 0 ? (
            <StartPicker days={d.todayDays} today={d.weekday} mode="individual" />
          ) : (
            <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex-1">
                <p className="font-semibold">{d.hasPlans ? "Nenhum treino marcado para hoje" : "Você ainda não tem planejamento"}</p>
                <p className="text-sm text-muted">
                  {d.hasPlans ? "Escolha qualquer dia do seu planejamento ou faça um treino livre." : "Crie um planejamento para ver o treino do dia aqui."}
                </p>
              </div>
              <Button asChild variant={d.hasPlans ? "primary" : "secondary"}>
                <Link href={d.hasPlans ? "/treino" : "/planejamento"}>{d.hasPlans ? "Escolher treino" : "Criar planejamento"}</Link>
              </Button>
            </Card>
          )}
        </section>
      )}

      {/* Semana e frequência */}
      <Card>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <CardTitle>Sua semana</CardTitle>
            <p className="text-sm text-muted">
              {d.weekCount} {d.weekCount === 1 ? "treino" : "treinos"}
              {d.weeklyTarget > 0 && ` de ${d.weeklyTarget} planejados`}
            </p>
          </div>
          <Link href="/evolucao" className="flex items-center gap-1 text-sm font-semibold text-primary">Evolução <ChevronRight className="size-4" /></Link>
        </div>
        <ol className="grid grid-cols-7 gap-1.5">
          {d.week.map((day, i) => {
            const isToday = day.date === d.today;
            return (
              <li key={day.date} className="flex flex-col items-center gap-1.5">
                <span className={cn("text-xs", isToday ? "font-bold text-primary" : "text-subtle")}>{WEEK_LETTERS[i]}</span>
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full border text-xs tabular-nums",
                    day.trained ? "border-primary bg-primary text-primary-foreground" :
                    day.planned ? "border-dashed border-primary/60 text-muted" : "border-border text-subtle",
                    isToday && !day.trained && "border-solid border-primary text-foreground",
                  )}
                  aria-label={`${formatDate(day.date, { weekday: "long", day: "numeric" })}: ${day.trained ? "treinou" : day.planned ? "treino planejado" : "sem treino"}`}
                >
                  {day.trained ? <Check className="size-4" /> : Number(day.date.slice(8))}
                </span>
              </li>
            );
          })}
        </ol>
        <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border/60 pt-4 text-center">
          <div><dt className="text-xs text-muted">No mês</dt><dd className="font-display text-2xl font-bold">{d.monthCount}</dd></div>
          <div><dt className="flex items-center justify-center gap-1 text-xs text-muted"><Flame className="size-3.5 text-primary" /> Sequência</dt><dd className="font-display text-2xl font-bold">{d.streak} <span className="text-sm font-medium text-muted">sem.</span></dd></div>
          <div><dt className="text-xs text-muted">Último treino</dt><dd className="font-display text-2xl font-bold">{d.lastWorkout ? formatDate(d.lastWorkout.date).replace(".", "") : "—"}</dd></div>
        </dl>
      </Card>

      {/* Casal */}
      {partner ? (
        <Card>
          <div className="mb-3 flex items-center gap-3">
            <Avatar name={partner.displayName} url={partner.avatarUrl} size={40} />
            <div className="min-w-0 flex-1">
              <CardTitle className="truncate">{firstName(partner.displayName)}</CardTitle>
              <p className="text-xs text-muted">{d.jointMonthCount} {d.jointMonthCount === 1 ? "treino juntos" : "treinos juntos"} neste mês</p>
            </div>
            <Button asChild size="sm"><Link href="/juntos"><HeartHandshake /> Treinar juntos</Link></Button>
          </div>
          {d.partnerActivity.length === 0 ? (
            <p className="text-sm text-muted">Nenhuma atividade recente compartilhada.</p>
          ) : (
            <ul className="grid gap-2">
              {d.partnerActivity.map((a) => (
                <li key={a.id} className="flex items-start gap-2 text-sm">
                  <Activity className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">{firstName(partner.displayName)} {a.text}</span>
                  <span className="shrink-0 text-xs text-subtle">{formatRelative(a.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : (
        <Card className="flex items-center gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"><UserPlus className="size-5" /></span>
          <div className="flex-1">
            <p className="font-semibold">Vincule a conta do seu par</p>
            <p className="text-sm text-muted">Treinem juntos e acompanhem a evolução do casal.</p>
          </div>
          <Button asChild size="sm" variant="secondary"><Link href="/casal">Convidar</Link></Button>
        </Card>
      )}

      {partner && partnerCycle && <PartnerCycleCard view={partnerCycle} partnerName={firstName(partner.displayName)} />}

      {/* Atalhos */}
      <nav aria-label="Atalhos" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Shortcut href="/treino" icon={Dumbbell} label="Treino individual" />
        <Shortcut href="/juntos" icon={HeartHandshake} label="Treinar juntos" />
        <Shortcut href="/planejamento" icon={ListChecks} label="Planejamentos" />
        <Shortcut href="/evolucao" icon={ChartLine} label="Evolução" />
        <Shortcut href="/coach" icon={Bot} label="AI Coach" />
        {d.viewer.cycleSyncEnabled && <Shortcut href="/ciclo" icon={CalendarHeart} label="Cycle Sync" />}
      </nav>
    </div>
  );
}

function Shortcut({ href, icon: Icon, label }: { href: string; icon: typeof Dumbbell; label: string }) {
  return (
    <Link href={href} className="flex min-h-20 flex-col justify-between gap-2 rounded-[var(--radius-lg)] border border-border/70 bg-card p-4 transition-colors hover:border-primary/50 hover:bg-card-hover">
      <Icon className="size-5 text-primary" />
      <span className="text-sm font-semibold">{label}</span>
    </Link>
  );
}
