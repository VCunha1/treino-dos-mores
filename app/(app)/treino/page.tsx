import type { Metadata } from "next";
import Link from "next/link";
import { HeartHandshake, ListChecks, PlayCircle } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { StartPicker } from "@/features/workout/start-picker";
import { getStartableDayList } from "@/services/startable";
import { getActiveParticipation, getPendingJointInvites } from "@/services/workout";
import { formatTime, weekdaySP } from "@/utils/format";

export const metadata: Metadata = { title: "Treinar" };

export default async function Page() {
  const [{ viewer, days }, active, invites] = await Promise.all([
    getStartableDayList({ includePartner: false }),
    getActiveParticipation(),
    getPendingJointInvites(),
  ]);
  const session = active?.workout_sessions;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Bora treinar" title="Treinar" description="Escolha o treino de hoje." />

      {session && (
        <Card className="mb-5 animate-slide-up border-primary/50 bg-primary/5">
          <div className="flex items-center gap-3">
            <PlayCircle className="size-9 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-semibold uppercase">Treino em andamento</p>
              <p className="truncate text-sm text-muted">{session.title}{session.started_at ? ` · desde ${formatTime(session.started_at)}` : ""}</p>
            </div>
          </div>
          <p className="mt-2 text-sm text-muted">Seu progresso foi salvo. Continue de onde parou ou finalize na tela do treino.</p>
          <Button asChild size="lg" className="mt-3 w-full">
            <Link href={session.kind === "joint" ? `/juntos/${session.id}` : `/treino/${session.id}`}>Continuar treino</Link>
          </Button>
        </Card>
      )}

      {invites.length > 0 && (
        <Card className="mb-5 border-primary/40">
          <p className="mb-2 flex items-center gap-2 font-semibold"><HeartHandshake className="size-5 text-primary" /> Convite para treinar juntos</p>
          {invites.map((i) => (
            <Button key={i.session_id} asChild variant="outline" className="w-full"><Link href={`/juntos/${i.session_id}`}>{i.workout_sessions.title}</Link></Button>
          ))}
        </Card>
      )}

      {!session && (
        <>
          {days.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="Nenhum planejamento ativo"
              description="Crie um planejamento ou comece um treino livre."
              action={<Button asChild><Link href="/planejamento">Criar planejamento</Link></Button>}
            />
          ) : null}
          <div className="mt-2"><StartPicker days={days} today={weekdaySP()} mode="individual" /></div>
          {viewer.couple?.partner && (
            <Button asChild variant="outline" size="lg" className="mt-4 w-full">
              <Link href="/juntos"><HeartHandshake /> Treinar juntos com {viewer.couple.partner.displayName.split(" ")[0]}</Link>
            </Button>
          )}
        </>
      )}
    </div>
  );
}
