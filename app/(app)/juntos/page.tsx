import type { Metadata } from "next";
import Link from "next/link";
import { HeartHandshake, PlayCircle, Radio, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { StartPicker } from "@/features/workout/start-picker";
import { getStartableDayList } from "@/services/startable";
import { getActiveParticipation, getPendingJointInvites } from "@/services/workout";
import { firstName, weekdaySP } from "@/utils/format";

export const metadata: Metadata = { title: "Treinar juntos" };

export default async function Page() {
  const [{ viewer, days }, active, invites] = await Promise.all([
    getStartableDayList({ includePartner: true }),
    getActiveParticipation(),
    getPendingJointInvites(),
  ]);
  const partner = viewer.couple?.partner;

  if (!partner) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Treinar juntos" />
        <EmptyState icon={Users} title="Vincule as contas primeiro" description="O modo Treinar Juntos conecta você e seu par em uma sessão em tempo real."
          action={<Button asChild><Link href="/casal">Ir para Casal</Link></Button>} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Modo casal" title="Treinar juntos" description={`Você e ${firstName(partner.displayName)} na mesma sessão, cada um com seus próprios registros.`} />

      {invites.map((i) => (
        <Card key={i.session_id} className="mb-4 animate-slide-up border-primary/50 bg-primary/5">
          <p className="flex items-center gap-2 font-display text-lg font-semibold uppercase"><HeartHandshake className="size-5 text-primary" /> {firstName(partner.displayName)} te convidou</p>
          <p className="mb-3 text-sm text-muted">{i.workout_sessions.title}</p>
          <Button asChild size="lg" className="w-full"><Link href={`/juntos/${i.session_id}`}>Ver convite</Link></Button>
        </Card>
      ))}

      {active?.workout_sessions ? (
        <Card className="border-primary/40">
          <p className="flex items-center gap-2 font-semibold"><PlayCircle className="size-5 text-primary" /> Você já está em um treino</p>
          <p className="mb-3 text-sm text-muted">{active.workout_sessions.title}</p>
          <Button asChild className="w-full">
            <Link href={active.workout_sessions.kind === "joint" ? `/juntos/${active.session_id}` : `/treino/${active.session_id}`}>Continuar</Link>
          </Button>
        </Card>
      ) : (
        <>
          <Card className="mb-4 grid gap-2 text-sm text-muted">
            <p className="flex gap-2"><Radio className="size-4 shrink-0 text-primary" /> Progresso, séries, descanso e status sincronizados em tempo real.</p>
            <p className="flex gap-2"><Users className="size-4 shrink-0 text-primary" /> Cargas e repetições são registradas separadamente para cada um.</p>
          </Card>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted">Escolha o treino da sessão</h2>
          <StartPicker days={days} today={weekdaySP()} mode="joint" />
          <p className="mt-3 text-xs text-subtle">{firstName(partner.displayName)} poderá usar o mesmo treino ou escolher um dia do próprio planejamento ao aceitar.</p>
        </>
      )}
    </div>
  );
}
