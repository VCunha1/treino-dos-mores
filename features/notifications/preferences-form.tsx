"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { getBrowserClient } from "@/lib/supabase/client";
import { friendlyError } from "@/utils/errors";

export type NotificationPrefs = {
  partner_workout_started: boolean;
  partner_exercise_progress: boolean;
  partner_workout_finished: boolean;
  partner_personal_record: boolean;
  joint_session_invites: boolean;
  plan_changes: boolean;
  couple_updates: boolean;
  partner_meals: boolean;
};

const ITEMS: [keyof NotificationPrefs, string, string][] = [
  ["joint_session_invites", "Convites para treinar juntos", "Quando seu par iniciar uma sessão conjunta."],
  ["partner_workout_started", "Início de treino do par", "Quando seu par começar um treino."],
  ["partner_workout_finished", "Treino finalizado", "Quando seu par concluir um treino."],
  ["partner_personal_record", "Recordes pessoais", "Quando seu par bater um recorde."],
  ["partner_meals", "Refeições do par", "Quando seu par registrar uma refeição compartilhada."],
  ["partner_exercise_progress", "Progresso por exercício", "Cada exercício iniciado/concluído (pode gerar muitas notificações)."],
  ["plan_changes", "Alterações no meu planejamento", "Quando o administrador alterar seus planos."],
  ["couple_updates", "Atualizações do casal", "Aceite de convite e mudanças no vínculo."],
];

export function NotificationPreferencesForm({ userId, initial }: { userId: string; initial: NotificationPrefs }) {
  const [prefs, setPrefs] = useState(initial);
  const supabase = getBrowserClient();

  async function toggle(key: keyof NotificationPrefs, value: boolean) {
    setPrefs((p) => ({ ...p, [key]: value }));
    const { error } = await supabase.from("notification_preferences").update({ [key]: value } as Partial<NotificationPrefs>).eq("user_id", userId);
    if (error) {
      setPrefs((p) => ({ ...p, [key]: !value }));
      toast.error(friendlyError(error));
    }
  }

  return (
    <Card className="grid gap-4">
      <div>
        <CardTitle>Notificações</CardTitle>
        <CardDescription>Escolha o que você quer receber. Notificações nunca incluem dados de saúde ou do Cycle Sync.</CardDescription>
      </div>
      {ITEMS.map(([key, label, hint]) => (
        <div key={key} className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">{label}</p>
            <p className="text-xs text-subtle">{hint}</p>
          </div>
          <Switch checked={prefs[key]} onCheckedChange={(v) => void toggle(key, v)} aria-label={label} />
        </div>
      ))}
    </Card>
  );
}
