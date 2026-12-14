import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Notice } from "@/components/ui/states";
import { CouplePanel } from "@/features/couple/couple-panel";
import { publicEnv } from "@/lib/env";
import { getCouplePageData } from "@/services/couple";

export const metadata: Metadata = { title: "Casal" };

export default async function Page(props: PageProps<"/casal">) {
  const [{ viewer, pendingInvitation, sharing }, sp] = await Promise.all([getCouplePageData(), props.searchParams]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Gerenciamento" title="Casal" description="Vínculo, convites e o que cada um compartilha." />
      {sp["boas-vindas"] && !viewer.couple && (
        <Notice tone="success" className="mb-4">Perfil salvo! Agora convide seu par ou insira o código que recebeu. Você também pode fazer isso depois.</Notice>
      )}
      <CouplePanel
        viewer={{ id: viewer.id, displayName: viewer.displayName, avatarUrl: viewer.avatarUrl }}
        couple={viewer.couple}
        pendingInvitation={pendingInvitation}
        sharing={{
          share_workout_activity: sharing.share_workout_activity,
          share_progress_stats: sharing.share_progress_stats,
          share_personal_records: sharing.share_personal_records,
          share_plans: sharing.share_plans,
        }}
        siteUrl={publicEnv.siteUrl}
      />
    </div>
  );
}
