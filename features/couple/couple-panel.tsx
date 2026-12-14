"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Copy, Crown, HeartHandshake, Link2, Share2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input, NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Notice } from "@/components/ui/states";
import { Switch } from "@/components/ui/switch";
import { formatDate, formatTime } from "@/utils/format";
import {
  acceptInvitationAction, createInvitationAction, leaveCoupleAction, revokeInvitationAction,
  transferAdminAction, updateSharingAction,
} from "./actions";

export type CouplePanelProps = {
  viewer: { id: string; displayName: string; avatarUrl: string | null };
  couple: { id: string; role: "admin" | "partner"; partner: { id: string; displayName: string; avatarUrl: string | null } | null } | null;
  pendingInvitation: { id: string; code: string; expires_at: string } | null;
  sharing: { share_workout_activity: boolean; share_progress_stats: boolean; share_personal_records: boolean; share_plans: boolean };
  siteUrl: string;
};

export function CouplePanel({ viewer, couple, pendingInvitation, sharing: initialSharing, siteUrl }: CouplePanelProps) {
  const [pending, start] = useTransition();
  const [code, setCode] = useState("");
  const [hours, setHours] = useState("72");
  const [sharing, setSharing] = useState(initialSharing);
  const isAdmin = couple?.role === "admin";
  const inviteLink = pendingInvitation ? `${siteUrl}/convite/${pendingInvitation.code}` : "";

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, success?: string) {
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else if (success) toast.success(success);
    });
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copiado!");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  }

  return (
    <div className="grid gap-4">
      {couple?.partner ? (
        <Card className="animate-slide-up">
          <div className="flex items-center gap-4">
            <div className="flex -space-x-3">
              <Avatar name={viewer.displayName} url={viewer.avatarUrl} size={56} className="ring-4 ring-card" />
              <Avatar name={couple.partner.displayName} url={couple.partner.avatarUrl} size={56} className="ring-4 ring-card" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-xl font-semibold uppercase">Vinculados</p>
              <p className="truncate text-sm text-muted">Você e {couple.partner.displayName}</p>
              <div className="mt-1 flex gap-1.5">
                <Badge variant={isAdmin ? "default" : "neutral"}>
                  {isAdmin && <Crown />} {isAdmin ? "Você é administrador(a)" : "Parceiro(a)"}
                </Badge>
              </div>
            </div>
          </div>
          <Notice className="mt-4">
            {isAdmin
              ? "Como administrador(a), você pode criar e editar os planejamentos do seu par. Isso não dá acesso a dados de saúde, Cycle Sync ou observações privadas."
              : "O administrador do casal pode organizar seus planejamentos. Seus dados privados, de saúde e do Cycle Sync continuam visíveis só para você."}
          </Notice>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild variant="secondary"><Link href="/juntos"><HeartHandshake /> Treinar juntos</Link></Button>
            {isAdmin && (
              <ConfirmDialog
                trigger={<Button variant="ghost" disabled={pending}><Crown /> Transferir administração</Button>}
                title="Transferir administração?"
                description={`${couple.partner.displayName} passará a administrar o vínculo e poderá gerenciar seus planejamentos.`}
                confirmLabel="Transferir"
                destructive={false}
                onConfirm={() => run(transferAdminAction, "Administração transferida.")}
              />
            )}
          </div>
        </Card>
      ) : couple && isAdmin ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Convite pendente</CardTitle>
              <CardDescription>Compartilhe o código ou link com seu par.</CardDescription>
            </div>
            <UserPlus className="size-6 text-primary" />
          </CardHeader>
          {pendingInvitation ? (
            <div className="grid gap-3">
              <button
                type="button"
                onClick={() => copy(pendingInvitation.code)}
                className="rounded-[var(--radius-md)] border border-dashed border-primary/50 bg-primary/5 py-4 text-center font-display text-4xl font-bold tracking-[0.3em] text-primary"
                aria-label="Copiar código do convite"
              >
                {pendingInvitation.code}
              </button>
              <p className="text-center text-xs text-subtle">
                Válido até {formatDate(pendingInvitation.expires_at, { day: "2-digit", month: "short" })} às {formatTime(pendingInvitation.expires_at)}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => copy(inviteLink)}><Link2 /> Copiar link</Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (navigator.share) void navigator.share({ title: "Treino dos Mores", text: "Vamos treinar juntos!", url: inviteLink }).catch(() => {});
                    else void copy(inviteLink);
                  }}
                >
                  <Share2 /> Compartilhar
                </Button>
              </div>
              <ConfirmDialog
                trigger={<Button variant="danger" disabled={pending}>Revogar convite</Button>}
                title="Revogar convite?"
                description="O código deixará de funcionar imediatamente."
                confirmLabel="Revogar"
                onConfirm={() => run(() => revokeInvitationAction(pendingInvitation.id), "Convite revogado.")}
              />
            </div>
          ) : (
            <InviteCreator hours={hours} setHours={setHours} pending={pending} onCreate={() => run(() => createInvitationAction(Number(hours)), "Convite criado.")} />
          )}
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Convidar meu par</CardTitle>
                <CardDescription>Quem cria o convite se torna administrador(a) do casal.</CardDescription>
              </div>
              <UserPlus className="size-6 text-primary" />
            </CardHeader>
            <InviteCreator hours={hours} setHours={setHours} pending={pending} onCreate={() => run(() => createInvitationAction(Number(hours)), "Convite criado.")} />
          </Card>
          <Card>
            <CardTitle className="mb-3">Recebi um código</CardTitle>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => acceptInvitationAction(code), "Vínculo criado! Agora vocês treinam juntos.");
              }}
            >
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="CÓDIGO"
                maxLength={8}
                className="font-display text-lg uppercase tracking-[0.25em]"
                aria-label="Código do convite"
              />
              <Button type="submit" loading={pending} disabled={code.length !== 8}>Aceitar</Button>
            </form>
          </Card>
        </>
      )}

      <Card className="grid gap-4">
        <div>
          <CardTitle>O que compartilho com meu par</CardTitle>
          <CardDescription>Você controla o que a outra pessoa vê. Cycle Sync tem permissões próprias e começa desativado.</CardDescription>
        </div>
        {(
          [
            ["share_workout_activity", "Atividade de treino", "Início, conclusão de treinos e exercícios, em tempo real."],
            ["share_progress_stats", "Estatísticas de progresso", "Volume, frequência, histórico de exercícios e metas."],
            ["share_personal_records", "Recordes pessoais", "Novos recordes de carga e de 1RM estimado."],
            ["share_plans", "Meus planejamentos", "Permite visualizar (não editar) seus planos."],
          ] as const
        ).map(([key, label, hint]) => (
          <div key={key} className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">{label}</p>
              <p className="text-xs text-subtle">{hint}</p>
            </div>
            <Switch
              checked={sharing[key]}
              aria-label={label}
              onCheckedChange={(v) => {
                setSharing((s) => ({ ...s, [key]: v }));
                start(async () => {
                  const res = await updateSharingAction({ [key]: v });
                  if (!res.ok) {
                    setSharing((s) => ({ ...s, [key]: !v }));
                    toast.error(res.error);
                  }
                });
              }}
            />
          </div>
        ))}
      </Card>

      {couple && (
        <Card className="border-danger/30">
          <CardTitle className="mb-1">Desfazer vínculo</CardTitle>
          <CardDescription className="mb-4">
            O acesso compartilhado termina imediatamente. Cada pessoa mantém seus planejamentos, histórico e dados.
          </CardDescription>
          <ConfirmDialog
            trigger={<Button variant="danger" disabled={pending}>Desfazer vínculo</Button>}
            title="Desfazer o vínculo do casal?"
            description="Vocês deixarão de ver atividades, progresso e planejamentos um do outro. Essa ação não exclui dados."
            confirmLabel="Desfazer vínculo"
            onConfirm={() => run(leaveCoupleAction, "Vínculo desfeito.")}
          />
        </Card>
      )}
    </div>
  );
}

function InviteCreator({ hours, setHours, pending, onCreate }: { hours: string; setHours: (v: string) => void; pending: boolean; onCreate: () => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
      <Field label="Validade do convite" htmlFor="validity">
        <NativeSelect id="validity" value={hours} onChange={(e) => setHours(e.target.value)}>
          <option value="24">24 horas</option>
          <option value="72">3 dias</option>
          <option value="168">7 dias</option>
        </NativeSelect>
      </Field>
      <Button onClick={onCreate} loading={pending}><Copy /> Gerar convite</Button>
    </div>
  );
}
