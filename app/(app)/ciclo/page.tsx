import type { Metadata } from "next";
import { io } from "next/cache";
import { CalendarHeart, EyeOff, History, Lock, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { EmptyState, Notice } from "@/components/ui/states";
import { AddPeriodButton, DeleteLogButton, PeriodActions, SymptomLogForm } from "@/features/cycle/cycle-forms";
import { CycleDangerZone, EnableCycleButton, SharingForm } from "@/features/cycle/cycle-privacy";
import { CycleCalendar } from "@/features/cycle/cycle-views";
import { LinkTabs } from "@/features/stats/widgets";
import {
  ENERGY, INTENSITY, PERMISSION_LABEL, PHASE_LABEL, REGULARITY, SYMPTOMS, cycleMonthMarks, diffDays, type SymptomKey,
} from "@/lib/cycle/cycle";
import { parseMonth } from "@/lib/stats/period";
import { getCyclePage } from "@/services/cycle";
import { firstName, formatDate, formatRelative, todayISO } from "@/utils/format";

export const metadata: Metadata = { title: "Cycle Sync" };

const TABS = ["registro", "calendario", "privacidade"] as const;
type Tab = (typeof TABS)[number];

export default async function Page({ searchParams }: PageProps<"/ciclo">) {
  const sp = await searchParams;
  await io(); // "hoje" depende do relógio
  const today = todayISO();
  const month = parseMonth(sp.mes, today.slice(0, 7));
  const tab: Tab = TABS.includes(sp.aba as Tab) ? (sp.aba as Tab) : sp.mes ? "calendario" : "registro";
  const d = await getCyclePage(month);
  const partner = d.viewer.couple?.partner ?? null;

  if (!d.prefs.module_enabled) {
    return (
      <div className="mx-auto grid max-w-2xl gap-5">
        <PageHeader className="mb-0" title="Cycle Sync" description="Registro opcional e privado do ciclo menstrual para ajustar a rotina de treino com mais autocuidado." />
        <Card className="grid gap-4">
          <ul className="grid gap-3 text-sm">
            <li className="flex gap-3"><Lock className="mt-0.5 size-4 shrink-0 text-primary" /> Seus registros são privados. Só você os acessa — inclusive o administrador dos treinos não tem acesso.</li>
            <li className="flex gap-3"><EyeOff className="mt-0.5 size-4 shrink-0 text-primary" /> Nada é compartilhado por padrão. Você escolhe o que seu par vê, por categoria, e pode revogar na hora.</li>
            <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" /> O AI Coach só usa estes dados se você autorizar. Cada mudança de permissão fica registrada para você consultar.</li>
            <li className="flex gap-3"><CalendarHeart className="mt-0.5 size-4 shrink-0 text-primary" /> Previsões são estimativas baseadas nos seus registros. Não há previsão de ovulação ou fertilidade e o app não serve como método contraceptivo nem diagnóstico.</li>
          </ul>
          <p className="text-xs text-subtle">Registro manual. Esta versão não importa dados de outros aplicativos de saúde.</p>
          <EnableCycleButton />
        </Card>
        {d.hasData && (
          <Card className="grid gap-3">
            <CardTitle>Registros guardados</CardTitle>
            <CardDescription>O Cycle Sync está desativado, mas você ainda tem registros salvos. Você pode excluí-los definitivamente.</CardDescription>
            <CycleDangerZone hasData />
          </Card>
        )}
      </div>
    );
  }

  const o = d.overview;
  const marks = cycleMonthMarks({ month, today, cycles: d.cycles, logDates: d.monthLogDates, overview: o });
  const partnerName = partner ? firstName(partner.displayName) : null;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Cycle Sync" description="Privado por padrão. Previsões são estimativas, não diagnóstico." />

      <Card className="mb-5 grid gap-3" aria-label="Resumo do ciclo">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-subtle">Agora</p>
            <p className="font-display text-xl font-semibold">{PHASE_LABEL[o?.estimated_phase ?? "unknown"]}</p>
          </div>
          <AddPeriodButton today={today} />
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-subtle">Último início</dt><dd className="font-medium">{o?.last_period_start ? formatDate(o.last_period_start, { day: "2-digit", month: "short" }) : "—"}</dd></div>
          <div><dt className="text-subtle">Ciclo médio</dt><dd className="font-medium">{o?.average_cycle_length ? `${String(o.average_cycle_length).replace(".", ",")} dias` : "—"}</dd></div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-subtle">Próxima (estimativa)</dt>
            <dd className="font-medium">
              {o?.prediction_reliable && o.predicted_next_start
                ? `${formatDate(o.predicted_next_start, { day: "2-digit", month: "short" })} ± ${o.prediction_window_days} dias`
                : "Sem estimativa"}
            </dd>
          </div>
        </dl>
        {o?.prediction_reliable && o.predicted_next_start && diffDays(today, o.predicted_next_start) > (o.prediction_window_days ?? 2) && (
          <p className="text-xs text-muted">A data estimada já passou. Quando a menstruação começar, registre o início para atualizar a estimativa.</p>
        )}
        {!o?.prediction_reliable && (
          <p className="text-xs text-muted">
            {o?.user_reported_irregular
              ? "Você indicou ciclo irregular, então não mostramos previsão — ela seria pouco confiável."
              : "A estimativa aparece depois de pelo menos 3 inícios de menstruação registrados com intervalos parecidos (21 a 45 dias)."}
          </p>
        )}
        <p className="text-xs text-subtle">Se sentir dor intensa ou fora do comum, pause o treino e procure um profissional de saúde.</p>
      </Card>

      <LinkTabs
        current={tab}
        tabs={[
          { key: "registro", label: "Registro", href: "/ciclo?aba=registro" },
          { key: "calendario", label: "Calendário", href: `/ciclo?aba=calendario&mes=${month}` },
          { key: "privacidade", label: "Privacidade", href: "/ciclo?aba=privacidade" },
        ]}
      />

      {tab === "registro" && (
        <div className="grid gap-5">
          <Card>
            <CardTitle className="mb-4">Como você está?</CardTitle>
            <SymptomLogForm today={today} recent={d.logs} />
          </Card>
          <section aria-labelledby="recent-logs" className="grid gap-2">
            <h2 id="recent-logs" className="font-semibold">Registros recentes</h2>
            {d.logs.length === 0 ? (
              <p className="text-sm text-muted">Nenhum registro de sintomas ainda.</p>
            ) : (
              <ul className="grid gap-2">
                {d.logs.map((l) => {
                  const s = Object.entries(l.symptoms) as [SymptomKey, 1 | 2 | 3][];
                  return (
                    <li key={l.id} className="flex items-start gap-3 rounded-[var(--radius-md)] border border-border/70 bg-card p-3">
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="font-medium">{formatDate(l.log_date, { weekday: "short", day: "2-digit", month: "short" })}</p>
                        <p className="text-muted">
                          {[
                            ...s.map(([k, i]) => `${k === "other" && l.other_symptoms ? l.other_symptoms : SYMPTOMS[k]} (${INTENSITY[i].toLowerCase()})`),
                            l.energy_level ? `disposição ${ENERGY[l.energy_level as 1].toLowerCase()}` : null,
                          ].filter(Boolean).join(" · ") || "Somente observação"}
                        </p>
                        {l.notes && <p className="mt-1 line-clamp-2 text-xs text-subtle">{l.notes}</p>}
                      </div>
                      <DeleteLogButton id={l.id} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {tab === "calendario" && (
        <div className="grid gap-5">
          <CycleCalendar month={month} today={today} marks={marks} />
          <section aria-labelledby="periods" className="grid gap-2">
            <h2 id="periods" className="font-semibold">Menstruações registradas</h2>
            {d.cycles.length === 0 ? (
              <EmptyState icon={CalendarHeart} title="Nenhum registro" description="Registre o início da sua menstruação para começar a ver estimativas." />
            ) : (
              <ul className="grid gap-2">
                {d.cycles.map((c, i) => {
                  const next = d.cycles[i - 1];
                  const length = next ? diffDays(next.period_start, c.period_start) : null;
                  return (
                    <li key={c.id} className="flex items-center gap-3 rounded-[var(--radius-md)] border border-border/70 bg-card p-3">
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="font-medium">
                          {formatDate(c.period_start, { day: "2-digit", month: "short", year: "numeric" })}
                          {c.period_end ? ` – ${formatDate(c.period_end, { day: "2-digit", month: "short" })}` : " · em andamento ou sem data de fim"}
                        </p>
                        <p className="text-xs text-muted">
                          {[length ? `ciclo de ${length} dias` : null, c.perceived_regularity ? REGULARITY[c.perceived_regularity as keyof typeof REGULARITY] : null].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <PeriodActions today={today} period={{ ...c, perceived_regularity: c.perceived_regularity as "regular" | "irregular" | "unsure" | null }} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {tab === "privacidade" && (
        <div className="grid gap-5">
          <Card>
            <CardTitle className="mb-1">Compartilhamento</CardTitle>
            <CardDescription className="mb-5">Tudo começa desligado. Desligar uma opção revoga o acesso na hora.</CardDescription>
            <SharingForm initial={d.prefs} partnerName={partnerName} />
          </Card>

          <Card>
            <CardTitle className="mb-1 flex items-center gap-2"><History className="size-4 text-primary" /> Histórico de consentimento</CardTitle>
            <CardDescription className="mb-4">Toda mudança de permissão fica registrada aqui e não pode ser editada.</CardDescription>
            {d.audit.length === 0 ? (
              <p className="text-sm text-muted">Sem registros.</p>
            ) : (
              <ol className="grid gap-2 text-sm" aria-label="Histórico de consentimento">
                {d.audit.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 border-b border-border/50 pb-2 last:border-0">
                    <span className="min-w-0">
                      <span className="block">{PERMISSION_LABEL[a.permission] ?? a.permission}</span>
                      <span className="text-xs text-subtle">{formatRelative(a.changed_at)}</span>
                    </span>
                    <span className={a.new_value ? "shrink-0 text-success" : "shrink-0 text-muted"}>
                      {a.previous_value === null ? (a.new_value ? "Ligado" : "Desligado (padrão)") : a.new_value ? "Concedido" : "Revogado"}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card className="grid gap-3">
            <CardTitle>Seus dados</CardTitle>
            <Notice>Você pode desativar o módulo ou excluir todos os registros a qualquer momento (LGPD).</Notice>
            <CycleDangerZone hasData={d.hasData} />
          </Card>
        </div>
      )}
    </div>
  );
}
