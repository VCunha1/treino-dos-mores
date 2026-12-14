import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { CalendarCheck, Dumbbell, Flame, HeartHandshake, Percent, Trophy, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ChartFrame, ColumnChart } from "@/components/charts/charts";
import { SERIES_COLORS } from "@/lib/charts/colors";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, Notice } from "@/components/ui/states";
import { ExerciseProgress } from "@/features/stats/exercise-progress";
import { Delta, LinkTabs, PeriodFilter, StatTile, TrainingCalendar, bucketLabel } from "@/features/stats/widgets";
import { PERIODS, parseMonth, parsePeriod, type PeriodKey } from "@/lib/stats/period";
import { getCoupleEvolution, getMyEvolution } from "@/services/stats";
import { firstName, formatDate, formatKg, formatVolume, todayISO } from "@/utils/format";

export const metadata: Metadata = { title: "Evolução" };

export default async function Page({ searchParams }: PageProps<"/evolucao">) {
  const sp = await searchParams;
  await io(); // "hoje" depende do relógio: só em tempo de requisição
  const period = parsePeriod(sp.periodo);
  const tab = sp.aba === "casal" ? "casal" : "eu";
  const month = parseMonth(sp.mes, todayISO().slice(0, 7));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Evolução" description="Seu progresso com base nos treinos concluídos." />
      <LinkTabs
        current={tab}
        tabs={[
          { key: "eu", label: "Eu", href: `/evolucao?periodo=${period}` },
          { key: "casal", label: "Casal", href: `/evolucao?aba=casal&periodo=${period}` },
        ]}
      />
      <div className="mb-4">
        <PeriodFilter current={period} basePath="/evolucao" extra={tab === "casal" ? { aba: "casal" } : {}} />
      </div>
      {tab === "casal" ? <CoupleTab period={period} /> : <MyTab period={period} month={month} />}
    </div>
  );
}

async function MyTab({ period, month }: { period: PeriodKey; month: string }) {
  const d = await getMyEvolution(period, month);
  const { current } = d.comparison;
  const rows = d.timeline.map((t) => ({ label: bucketLabel(t.key, d.range.bucket), sessions: t.sessions, volume: t.volume }));
  const unit = d.range.bucket === "week" ? "semana" : "mês";

  if (d.comparison.current.sessions === 0 && d.comparison.previous.sessions === 0 && d.exercises.length === 0) {
    return (
      <div className="grid gap-4">
        <EmptyState icon={Dumbbell} title="Ainda não há treinos neste período" description="Conclua um treino para começar a acompanhar sua evolução."
          action={<Button asChild><Link href="/treino">Começar treino</Link></Button>} />
        <TrainingCalendar month={month} days={d.calendarDays} today={d.today} hrefFor={(m) => `/evolucao?periodo=${period}&mes=${m}`} />
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Treinos" value={String(current.sessions)} icon={CalendarCheck}><Delta value={d.comparison.sessionsChange} /></StatTile>
        <StatTile label="Volume total" value={formatVolume(current.volume)} icon={Dumbbell}><Delta value={d.comparison.volumeChange} /></StatTile>
        <StatTile label="Consistência" value={`${current.consistency}%`} icon={Percent}>
          <p className="text-xs text-subtle">semanas com treino</p>
        </StatTile>
        <StatTile label="Sequência" value={`${d.streak} sem.`} icon={Flame}>
          <p className="text-xs text-subtle">semanas seguidas</p>
        </StatTile>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <ChartFrame title={`Treinos por ${unit}`} subtitle={`Média de ${current.perWeek.toLocaleString("pt-BR")} por semana`}>
          <ColumnChart rows={rows} series={[{ key: "sessions", name: "Treinos", color: SERIES_COLORS.single }]} integer caption={`Treinos por ${unit} em ${PERIODS[period].label}`} />
        </ChartFrame>
        <ChartFrame title={`Volume por ${unit}`} subtitle="Soma de carga × repetições das séries concluídas">
          <ColumnChart rows={rows} series={[{ key: "volume", name: "Volume", color: SERIES_COLORS.single }]} valueFormat="volume" caption={`Volume por ${unit} em ${PERIODS[period].label}`} />
        </ChartFrame>
      </div>

      <ExerciseProgress exercises={d.exercises} />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardTitle className="mb-3 flex items-center gap-2"><Trophy className="size-5 text-primary" /> Recordes no período</CardTitle>
          {d.recentRecords.length === 0 ? (
            <p className="text-sm text-muted">Nenhum recorde novo neste período. O primeiro registro de cada exercício vira a sua marca de referência.</p>
          ) : (
            <ul className="grid gap-2">
              {d.recentRecords.map((r, i) => (
                <li key={i} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate">{r.name} <span className="text-subtle">· {formatDate(r.date)}</span></span>
                  <span className="shrink-0 font-semibold text-primary">{formatKg(r.value)}{r.reps ? ` × ${r.reps}` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardTitle className="mb-3">Melhores marcas</CardTitle>
          {d.bests.length === 0 ? (
            <p className="text-sm text-muted">Suas melhores cargas aparecem aqui após o primeiro treino.</p>
          ) : (
            <div className="max-h-72 overflow-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted">
                  <tr><th className="pb-2 text-left font-medium">Exercício</th><th className="pb-2 text-right font-medium">Carga máx.</th><th className="pb-2 text-right font-medium">1RM est.</th></tr>
                </thead>
                <tbody>
                  {d.bests.map((b) => (
                    <tr key={b.exerciseId} className="border-t border-border/60">
                      <td className="py-1.5 pr-2">{b.name}</td>
                      <td className="py-1.5 text-right tabular-nums">{formatKg(b.maxLoad)}</td>
                      <td className="py-1.5 text-right tabular-nums text-muted">{formatKg(b.e1rm)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <TrainingCalendar month={month} days={d.calendarDays} today={d.today} hrefFor={(m) => `/evolucao?periodo=${period}&mes=${m}`} />
    </div>
  );
}

async function CoupleTab({ period }: { period: PeriodKey }) {
  const d = await getCoupleEvolution(period);
  if (!d.partner) {
    return <EmptyState icon={Users} title="Vincule as contas para ver o progresso do casal" action={<Button asChild><Link href="/casal">Ir para Casal</Link></Button>} />;
  }
  const partnerName = firstName(d.partner.displayName) || "Seu par";
  const unit = d.range.bucket === "week" ? "semana" : "mês";
  const rows = d.me.timeline.map((t, i) => ({
    label: bucketLabel(t.key, d.range.bucket),
    me: t.sessions,
    partner: d.them ? d.them.timeline[i]?.sessions ?? 0 : null,
  }));
  const series = [
    { key: "me", name: "Você", color: SERIES_COLORS.me },
    ...(d.them ? [{ key: "partner", name: partnerName, color: SERIES_COLORS.partner }] : []),
  ];

  return (
    <div className="grid gap-4">
      <Notice>
        Aqui cada pessoa é comparada com ela mesma: variação percentual e consistência. Cargas absolutas não são comparadas entre vocês.
      </Notice>

      <Card className="border-primary/30 bg-gradient-to-br from-card to-surface">
        <div className="flex items-center gap-3">
          <span className="inline-flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary"><HeartHandshake className="size-6" /></span>
          <div className="flex-1">
            <p className="text-xs font-medium text-muted">Treinos juntos em {PERIODS[period].label}</p>
            <p className="font-display text-3xl font-bold leading-tight">{d.joint.current.sessions}</p>
          </div>
          <Delta value={d.joint.sessionsChange} />
        </div>
      </Card>

      {!d.them && (
        <Notice tone="warning">
          {partnerName} não compartilha estatísticas de progresso. Essa opção fica em Casal → “O que compartilho com meu par” e pode ser ativada só por {partnerName}.
        </Notice>
      )}

      <div className={d.them ? "grid gap-3 md:grid-cols-2" : "grid gap-3"}>
        <PersonCard name="Você" color={SERIES_COLORS.me} data={d.me} />
        {d.them && <PersonCard name={partnerName} color={SERIES_COLORS.partner} data={d.them} />}
      </div>

      <ChartFrame title={`Treinos por ${unit}`} subtitle="Frequência de cada um no período">
        <ColumnChart rows={rows} series={series} integer caption={`Treinos por ${unit} de cada pessoa do casal`} />
      </ChartFrame>
    </div>
  );
}

function PersonCard({ name, color, data }: {
  name: string;
  color: string;
  data: { comparison: { current: { sessions: number; consistency: number; perWeek: number }; sessionsChange: number | null; volumeChange: number | null }; streak: number };
}) {
  const c = data.comparison;
  return (
    <Card>
      <p className="mb-3 flex items-center gap-2 font-semibold"><span className="size-3 rounded-sm" style={{ background: color }} aria-hidden /> {name}</p>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-xs text-muted">Treinos</dt><dd className="font-display text-2xl font-bold">{c.current.sessions}</dd><Delta value={c.sessionsChange} label="" /></div>
        <div><dt className="text-xs text-muted">Consistência</dt><dd className="font-display text-2xl font-bold">{c.current.consistency}%</dd><p className="text-xs text-subtle">semanas com treino</p></div>
        <div><dt className="text-xs text-muted">Evolução do volume</dt><dd><Delta value={c.volumeChange} label="vs período anterior" /></dd></div>
        <div><dt className="text-xs text-muted">Sequência</dt><dd className="font-semibold">{data.streak} {data.streak === 1 ? "semana" : "semanas"}</dd></div>
      </dl>
    </Card>
  );
}
