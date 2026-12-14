import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Clock, Dumbbell, HeartHandshake, Layers, PartyPopper, Trophy } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Notice } from "@/components/ui/states";
import { getHistoryDetail } from "@/services/history";
import { formatDateLong, formatDuration, formatKg, formatVolume } from "@/utils/format";

export const metadata: Metadata = { title: "Resumo do treino" };

const RECORD_LABEL: Record<string, string> = { max_load: "Carga máxima", estimated_1rm: "1RM estimado", session_volume: "Volume no exercício" };

export default async function Page(props: PageProps<"/historico/[id]">) {
  const [{ id }, sp] = await Promise.all([props.params, props.searchParams]);
  const d = await getHistoryDetail(id);
  const me = d.participants.find((p) => p.user_id === d.viewer.id);
  if (!me) notFound();
  if (me.status === "active") redirect(d.session.kind === "joint" ? `/juntos/${id}` : `/treino/${id}`);
  const justFinished = sp.finalizado === "1";
  const isJoint = d.session.kind === "joint";
  const shown = d.participants.filter((p) => p.status === "finished" || p.user_id === d.viewer.id);
  const partnerStillActive = d.participants.find((p) => p.user_id !== d.viewer.id && p.status === "active");

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back="/historico" eyebrow={isJoint ? "Treinamos juntos" : "Treino individual"} title={d.session.title}
        description={me.finished_at ? formatDateLong(me.finished_at) : undefined} />

      {justFinished && (
        <Card className="mb-4 animate-slide-up border-primary/40 bg-primary/5 text-center">
          <PartyPopper className="mx-auto mb-2 size-9 text-primary" />
          <p className="font-display text-2xl font-bold uppercase">Treino concluído!</p>
          <p className="text-sm text-muted">Mais um passo na evolução.</p>
        </Card>
      )}

      {me.status === "left" && <Notice tone="warning" className="mb-4">Este treino foi descartado e não conta nas estatísticas.</Notice>}
      {partnerStillActive && <Notice className="mb-4">Seu par ainda está treinando. O resumo conjunto será atualizado quando terminar.</Notice>}

      {d.records.filter((r) => r.user_id === d.viewer.id).length > 0 && (
        <Card className="mb-4 border-primary/40">
          <CardTitle className="mb-3 flex items-center gap-2"><Trophy className="size-5 text-primary" /> Novos recordes</CardTitle>
          <ul className="grid gap-2">
            {d.records.filter((r) => r.user_id === d.viewer.id).map((r) => (
              <li key={r.id} className="flex justify-between gap-2 text-sm">
                <span>{r.exercises?.name} <span className="text-subtle">· {RECORD_LABEL[r.record_type]}</span></span>
                <span className="font-semibold text-primary">{r.record_type === "session_volume" ? formatVolume(r.value) : formatKg(r.value)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className={isJoint && shown.length > 1 ? "grid gap-4 md:grid-cols-2" : "grid gap-4"}>
        {shown.map((p) => {
          const name = p.user_id === d.viewer.id ? "Você" : (p.profiles?.display_name ?? "Seu par");
          const exs = d.exercises.filter((e) => e.user_id === p.user_id);
          return (
            <div key={p.id} className="grid content-start gap-3">
              {isJoint && (
                <div className="flex items-center gap-2">
                  <Avatar name={name} size={32} />
                  <p className="font-semibold">{name}</p>
                  {p.status !== "finished" && <Badge variant="neutral">{p.status === "active" ? "Treinando" : "Não concluiu"}</Badge>}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <Stat icon={Dumbbell} label="Volume" value={formatVolume(p.total_volume_kg)} />
                <Stat icon={Layers} label="Séries" value={String(p.total_sets)} />
                <Stat icon={Clock} label="Duração" value={formatDuration(p.duration_seconds)} />
              </div>
              {exs.map((e) => {
                const sets = d.sets.filter((s) => s.session_exercise_id === e.id && s.completed);
                return (
                  <Card key={e.id} className="p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="font-semibold">{e.exercises?.name}</p>
                      {e.status === "skipped" && <Badge variant="neutral">Pulado</Badge>}
                    </div>
                    {sets.length === 0 ? (
                      <p className="text-sm text-subtle">Nenhuma série registrada.</p>
                    ) : (
                      <ol className="grid gap-1 text-sm">
                        {sets.map((s) => (
                          <li key={s.id} className="flex justify-between text-muted">
                            <span>Série {s.set_number}</span>
                            <span className="font-medium text-foreground tabular-nums">{s.reps ?? "—"} reps · {formatKg(s.load_kg)}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                    {e.notes && <p className="mt-2 text-xs text-subtle">📝 {e.notes}</p>}
                  </Card>
                );
              })}
            </div>
          );
        })}
      </div>

      {d.privateNotes && (
        <Card className="mt-4">
          <p className="mb-1 text-sm font-semibold">Minhas observações (privadas)</p>
          <p className="whitespace-pre-line text-sm text-muted">{d.privateNotes}</p>
        </Card>
      )}

      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <Button asChild variant="secondary"><Link href="/evolucao">Ver evolução</Link></Button>
        {isJoint ? (
          <Button asChild variant="secondary"><Link href="/evolucao?aba=casal"><HeartHandshake /> Progresso do casal</Link></Button>
        ) : (
          <Button asChild variant="secondary"><Link href="/inicio">Voltar ao início</Link></Button>
        )}
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Dumbbell; label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-md)] border border-border/70 bg-card p-3 text-center">
      <Icon className="mx-auto mb-1 size-4 text-primary" />
      <p className="font-display text-lg font-bold leading-tight">{value}</p>
      <p className="text-[0.7rem] uppercase tracking-wide text-subtle">{label}</p>
    </div>
  );
}
