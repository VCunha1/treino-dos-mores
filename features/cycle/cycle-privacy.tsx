"use client";
import { useState, useTransition } from "react";
import { Bot, Lock, ShieldOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Switch } from "@/components/ui/switch";
import { SHARE_PERMISSIONS, type SharePermission } from "@/lib/cycle/cycle";
import type { CyclePrefs } from "@/services/cycle";
import { deleteAllCycleDataAction, revokeAllCycleSharingAction, setCyclePermissionAction } from "./actions";

export function EnableCycleButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      loading={pending}
      onClick={() => start(async () => {
        const res = await setCyclePermissionAction("module_enabled", true);
        if (res.ok) toast.success("Cycle Sync ativado. Nada é compartilhado até você permitir.");
        else toast.error(res.error);
      })}
    >
      Ativar Cycle Sync
    </Button>
  );
}

function PermissionRow({
  id, label, hint, checked, disabled, onChange,
}: { id: string; label: string; hint: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        <p className="text-xs text-subtle">{hint}</p>
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

/** Consentimento por categoria. Tudo começa desligado; cada mudança é auditada no banco. */
export function SharingForm({ initial, partnerName }: { initial: CyclePrefs; partnerName: string | null }) {
  const [prefs, setPrefs] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const anyShared = (Object.keys(SHARE_PERMISSIONS) as SharePermission[]).some((k) => prefs[k]) || prefs.allow_ai_usage;

  async function toggle(key: keyof CyclePrefs, value: boolean) {
    setBusy(key);
    setPrefs((p) => ({ ...p, [key]: value }));
    const res = await setCyclePermissionAction(key, value);
    setBusy(null);
    if (!res.ok) {
      setPrefs((p) => ({ ...p, [key]: !value }));
      toast.error(res.error);
    } else {
      toast.success(value ? "Permissão concedida." : "Permissão revogada.");
    }
  }

  return (
    <div className="grid gap-6">
      <section className="grid gap-4" aria-labelledby="share-partner">
        <div>
          <h3 id="share-partner" className="font-semibold">Com {partnerName ?? "seu par"}</h3>
          <p className="text-sm text-muted">
            {partnerName
              ? `${partnerName} só vê o que estiver ligado aqui — nunca suas observações nem seu histórico. Ser administrador(a) dos treinos não dá acesso a estes dados.`
              : "Você ainda não tem um par vinculado. As permissões valem quando houver vínculo."}
          </p>
        </div>
        {(Object.keys(SHARE_PERMISSIONS) as SharePermission[]).map((k) => (
          <PermissionRow key={k} id={`perm-${k}`} label={SHARE_PERMISSIONS[k].label} hint={SHARE_PERMISSIONS[k].hint} checked={prefs[k]} disabled={busy === k} onChange={(v) => void toggle(k, v)} />
        ))}
      </section>

      <section className="grid gap-4 border-t border-border/70 pt-5" aria-labelledby="share-ai">
        <h3 id="share-ai" className="flex items-center gap-2 font-semibold"><Bot className="size-4 text-primary" /> AI Coach</h3>
        <PermissionRow
          id="perm-allow_ai_usage"
          label="Permitir uso pelo AI Coach"
          hint="Envia ao provedor de IA apenas sintomas e disposição dos últimos 7 dias e a estimativa da próxima menstruação, sem observações. Você ainda escolhe, em cada conversa, se inclui o ciclo."
          checked={prefs.allow_ai_usage}
          disabled={busy === "allow_ai_usage"}
          onChange={(v) => void toggle("allow_ai_usage", v)}
        />
      </section>

      {anyShared && (
        <Button
          variant="secondary"
          loading={pending}
          onClick={() => start(async () => {
            const res = await revokeAllCycleSharingAction();
            if (!res.ok) { toast.error(res.error); return; }
            setPrefs((p) => ({ ...p, share_estimated_phase: false, share_next_period_prediction: false, share_symptoms: false, share_energy_summary: false, allow_ai_usage: false }));
            toast.success("Todos os compartilhamentos foram revogados.");
          })}
        >
          <ShieldOff /> Revogar tudo agora
        </Button>
      )}
    </div>
  );
}

export function CycleDangerZone({ hasData }: { hasData: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <ConfirmDialog
        trigger={<Button variant="secondary"><Lock /> Desativar Cycle Sync</Button>}
        title="Desativar o Cycle Sync?"
        description="Seu par e o AI Coach deixam de receber qualquer informação do ciclo imediatamente. Seus registros continuam guardados e privados; para apagá-los, use “Excluir todos os registros”."
        confirmLabel="Desativar"
        destructive={false}
        onConfirm={async () => {
          const res = await setCyclePermissionAction("module_enabled", false);
          if (res.ok) toast.success("Cycle Sync desativado.");
          else toast.error(res.error);
        }}
      />
      <ConfirmDialog
        trigger={<Button variant="danger" disabled={!hasData}><Trash2 /> Excluir todos os registros</Button>}
        title="Excluir todos os registros do ciclo?"
        description="Todas as menstruações, sintomas, disposição e observações serão apagados permanentemente. Esta ação não pode ser desfeita. O histórico de consentimento é mantido como registro das suas escolhas."
        confirmLabel="Excluir tudo"
        onConfirm={async () => {
          const res = await deleteAllCycleDataAction();
          if (res.ok) toast.success(res.message ?? "Registros excluídos.");
          else toast.error(res.error);
        }}
      />
    </div>
  );
}
