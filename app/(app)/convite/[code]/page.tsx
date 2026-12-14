import type { Metadata } from "next";
import Link from "next/link";
import { HeartHandshake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/states";
import { AcceptInviteButton } from "@/features/couple/accept-invite";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/services/viewer";
import { formatDate } from "@/utils/format";

export const metadata: Metadata = { title: "Convite" };

export default async function Page(props: PageProps<"/convite/[code]">) {
  const { code } = await props.params;
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data } = await supabase.rpc("preview_couple_invitation", { p_code: code });
  const invite = data?.[0];

  return (
    <div className="mx-auto max-w-md pt-6">
      <Card className="text-center">
        <HeartHandshake className="mx-auto mb-3 size-10 text-primary" />
        {!invite ? (
          <Notice tone="warning">Convite não encontrado. Confira o link ou peça um novo código.</Notice>
        ) : invite.status !== "pending" ? (
          <Notice tone="warning">Este convite {invite.status === "expired" ? "expirou" : "não está mais disponível"}. Peça um novo ao seu par.</Notice>
        ) : viewer.couple ? (
          <Notice tone="warning">Você já está vinculado(a) a um casal. Desfaça o vínculo atual em Casal antes de aceitar outro convite.</Notice>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold uppercase">{invite.inviter_name || "Alguém"} convidou você</h1>
            <p className="mt-2 text-sm text-muted">
              Ao aceitar, vocês poderão treinar juntos e acompanhar o que cada um escolher compartilhar. {invite.inviter_name || "Quem convidou"} será
              administrador(a) e poderá organizar seus planejamentos — mas nunca verá seus dados privados de saúde ou do Cycle Sync.
            </p>
            <p className="mb-5 mt-2 text-xs text-subtle">Válido até {formatDate(invite.expires_at, { day: "2-digit", month: "long" })}</p>
            <AcceptInviteButton code={code} />
          </>
        )}
        {(!invite || invite.status !== "pending" || viewer.couple) && (
          <Button asChild variant="secondary" className="mt-4"><Link href="/casal">Ir para Casal</Link></Button>
        )}
      </Card>
    </div>
  );
}
