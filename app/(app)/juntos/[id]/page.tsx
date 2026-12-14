import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/states";
import { JoinScreen } from "@/features/workout/join-screen";
import { WorkoutRunner } from "@/features/workout/workout-runner";
import { getStartableDayList } from "@/services/startable";
import { getSessionForViewer } from "@/services/workout";
import { firstName, weekdaySP } from "@/utils/format";

export const metadata: Metadata = { title: "Treinar juntos" };

export default async function Page(props: PageProps<"/juntos/[id]">) {
  const { id } = await props.params;
  const { viewer, bundle, privateNotes, prefs } = await getSessionForViewer(id);
  if (!bundle) notFound();
  if (bundle.session.kind !== "joint") redirect(`/treino/${id}`);
  const me = bundle.participants.find((p) => p.user_id === viewer.id);
  if (!me) notFound();

  if (me.status === "invited") {
    const { days } = await getStartableDayList({ includePartner: false });
    const inviter = bundle.participants.find((p) => p.user_id === bundle.session.created_by);
    if (bundle.session.status === "completed" || bundle.session.status === "cancelled") {
      return <div className="mx-auto max-w-md"><Notice tone="warning">Esta sessão já terminou.</Notice></div>;
    }
    return (
      <div className="mx-auto max-w-md">
        <JoinScreen
          sessionId={id}
          title={bundle.session.title}
          inviterName={firstName(inviter?.profiles?.display_name) || "Seu par"}
          hasTemplate={!!bundle.session.plan_day_id}
          ownDays={days}
          today={weekdaySP()}
        />
      </div>
    );
  }
  if (me.status === "declined") {
    return (
      <div className="mx-auto grid max-w-md gap-3">
        <Notice>Você recusou este convite.</Notice>
        <Button asChild variant="secondary"><Link href="/juntos">Voltar</Link></Button>
      </div>
    );
  }
  if (me.status !== "active") redirect(`/historico/${id}`);

  return (
    <div className="mx-auto max-w-2xl">
      <WorkoutRunner initial={bundle} userId={viewer.id} prefs={prefs} privateNotes={privateNotes} />
    </div>
  );
}
