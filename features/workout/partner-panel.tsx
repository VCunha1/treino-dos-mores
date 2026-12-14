"use client";
import { Activity, Wifi, WifiOff } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { useNow } from "@/hooks/use-now";
import { PARTICIPANT_STATE_LABELS } from "@/lib/constants";
import { remainingSeconds } from "@/lib/workout/timer";
import { formatClock, formatKg } from "@/utils/format";
import type { ParticipantRow, SessionBundle } from "./types";

/** Progresso do par em tempo real. Mostra apenas os registros DELE(A); nunca mistura com os seus. */
export function PartnerPanel({ partner, bundle }: { partner: ParticipantRow; bundle: SessionBundle }) {
  const now = useNow(1000);
  const name = partner.profiles?.display_name || "Seu par";
  const exercises = bundle.exercises.filter((e) => e.user_id === partner.user_id);
  const sets = bundle.sets.filter((s) => s.user_id === partner.user_id);
  const doneSets = sets.filter((s) => s.completed);
  const planned = exercises.filter((e) => e.status !== "skipped").reduce((n, e) => n + e.planned_sets, 0);
  const current = exercises.find((e) => e.id === partner.current_exercise_id);
  const lastSet = [...doneSets].sort((a, b) => (a.completed_at ?? "").localeCompare(b.completed_at ?? "")).at(-1);
  const lastSetExercise = lastSet ? exercises.find((e) => e.id === lastSet.session_exercise_id) : undefined;
  const online = partner.last_seen_at && now !== null ? now - new Date(partner.last_seen_at).getTime() < 75_000 : false;
  const resting = partner.state === "resting" && partner.rest_ends_at && now !== null;
  const restLeft = resting
    ? remainingSeconds({ durationSeconds: partner.rest_duration_seconds ?? 0, endsAt: partner.rest_ends_at, pausedRemaining: partner.rest_paused_remaining_seconds }, now ?? undefined)
    : 0;

  const statusLabel =
    partner.status === "invited" ? "Convite enviado" :
    partner.status === "declined" ? "Recusou o convite" :
    partner.status === "left" ? "Saiu da sessão" :
    partner.status === "finished" ? "Treino finalizado" :
    PARTICIPANT_STATE_LABELS[partner.state] ?? partner.state;

  return (
    <Card className="border-primary/20 bg-gradient-to-br from-card to-surface">
      <div className="flex items-center gap-3">
        <Avatar name={name} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{name}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={partner.state === "resting" ? "warning" : partner.status === "finished" ? "success" : "default"}>
              <Activity /> {statusLabel}
            </Badge>
            {partner.status === "active" && (
              <span className="inline-flex items-center gap-1 text-xs text-subtle">
                {online ? <Wifi className="size-3 text-success" /> : <WifiOff className="size-3" />}
                {online ? "online" : "sem sinal"}
              </span>
            )}
          </div>
        </div>
        {resting && restLeft > 0 && <span className="font-display text-xl font-bold tabular-nums text-warning">{formatClock(restLeft)}</span>}
      </div>
      {partner.status !== "invited" && partner.status !== "declined" && (
        <div className="mt-3 grid gap-2 text-sm">
          {current && <p className="text-muted">Agora: <span className="font-semibold text-foreground">{current.exercises?.name}</span></p>}
          {lastSet && (
            <p className="text-muted">
              Última série: <span className="font-semibold text-foreground">{lastSet.reps ?? "—"} reps · {formatKg(lastSet.load_kg)}</span>
              {lastSetExercise && <span className="text-subtle"> ({lastSetExercise.exercises?.name})</span>}
            </p>
          )}
          <div className="flex items-center gap-2">
            <ProgressBar value={planned ? (doneSets.length / planned) * 100 : 0} />
            <span className="shrink-0 text-xs text-subtle">{doneSets.length}/{planned}</span>
          </div>
        </div>
      )}
    </Card>
  );
}
