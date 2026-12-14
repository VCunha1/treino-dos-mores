"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { HeartHandshake } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { declineJointAction, joinJointAction } from "./actions";
import { StartPicker, type StartableDay } from "./start-picker";

export function JoinScreen({
  sessionId, title, inviterName, hasTemplate, ownDays, today,
}: {
  sessionId: string; title: string; inviterName: string; hasTemplate: boolean; ownDays: StartableDay[]; today: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-4">
      <Card className="text-center">
        <HeartHandshake className="mx-auto mb-2 size-10 text-primary" />
        <h1 className="font-display text-2xl font-bold uppercase">{inviterName} quer treinar com você</h1>
        <p className="mt-1 text-sm text-muted">{title}</p>
      </Card>
      {hasTemplate && (
        <Button size="xl" loading={pending} onClick={() => start(async () => {
          const res = await joinJointAction(sessionId, null);
          if (!res.ok) toast.error(res.error);
          else router.refresh();
        })}>
          Entrar com o mesmo treino
        </Button>
      )}
      <p className="text-center text-xs text-subtle">
        {hasTemplate ? "Você recebe os mesmos exercícios, mas com suas próprias cargas sugeridas (do seu histórico)." : "Escolha seu treino para esta sessão."}
      </p>
      {ownDays.length > 0 && (
        <details open={!hasTemplate} className="grid gap-2">
          <summary className="cursor-pointer py-2 text-sm font-semibold text-muted">Ou escolha um dia do seu planejamento</summary>
          <StartPicker days={ownDays} today={today} mode="join" joinSessionId={sessionId} onJoined={() => router.refresh()} />
        </details>
      )}
      <Button variant="ghost" disabled={pending} onClick={() => start(async () => {
        const res = await declineJointAction(sessionId);
        if (!res.ok) toast.error(res.error);
        else { toast("Convite recusado."); router.push("/inicio"); }
      })}>
        Agora não
      </Button>
    </div>
  );
}
