import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { WorkoutRunner } from "@/features/workout/workout-runner";
import { getSessionForViewer } from "@/services/workout";

export const metadata: Metadata = { title: "Treino em andamento" };

export default async function Page(props: PageProps<"/treino/[id]">) {
  const { id } = await props.params;
  const { viewer, bundle, privateNotes, prefs } = await getSessionForViewer(id);
  if (!bundle) notFound();
  if (bundle.session.kind === "joint") redirect(`/juntos/${id}`);
  const me = bundle.participants.find((p) => p.user_id === viewer.id);
  if (!me) notFound();
  if (me.status !== "active") redirect(`/historico/${id}`);
  return (
    <div className="mx-auto max-w-2xl">
      <WorkoutRunner initial={bundle} userId={viewer.id} prefs={prefs} privateNotes={privateNotes} />
    </div>
  );
}
