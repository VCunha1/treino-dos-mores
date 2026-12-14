"use client";
import { useState } from "react";
import { Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { idleTimer, type TimerState } from "@/lib/workout/timer";
import type { SessionRow } from "./types";
import { RestTimer } from "./rest-timer";

/** Temporizador opcional, sincronizado para os dois participantes via Realtime. */
export function SharedTimer({
  session,
  onChange,
  soundEnabled,
  vibrationEnabled,
}: {
  session: SessionRow;
  onChange: (p: { shared_timer_duration_seconds: number | null; shared_timer_ends_at: string | null; shared_timer_paused_remaining_seconds: number | null }) => void;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
}) {
  const enabled = session.shared_timer_duration_seconds !== null;
  const [open, setOpen] = useState(enabled);
  if (!open && !enabled) {
    return (
      <Button variant="secondary" onClick={() => { setOpen(true); onChange({ shared_timer_duration_seconds: 90, shared_timer_ends_at: null, shared_timer_paused_remaining_seconds: null }); }}>
        <Timer /> Usar temporizador compartilhado
      </Button>
    );
  }
  const timer: TimerState = {
    durationSeconds: session.shared_timer_duration_seconds ?? 90,
    endsAt: session.shared_timer_ends_at,
    pausedRemaining: session.shared_timer_paused_remaining_seconds,
  };
  const push = (t: TimerState) =>
    onChange({ shared_timer_duration_seconds: t.durationSeconds, shared_timer_ends_at: t.endsAt, shared_timer_paused_remaining_seconds: t.pausedRemaining });
  return (
    <div className="grid gap-1">
      <RestTimer
        timer={timer}
        onChange={push}
        soundEnabled={soundEnabled}
        vibrationEnabled={vibrationEnabled}
        label="Temporizador compartilhado"
        onSkip={() => push(idleTimer(timer.durationSeconds))}
      />
      <button
        type="button"
        className="justify-self-end text-xs text-subtle hover:text-foreground"
        onClick={() => { setOpen(false); onChange({ shared_timer_duration_seconds: null, shared_timer_ends_at: null, shared_timer_paused_remaining_seconds: null }); }}
      >
        Desativar temporizador compartilhado
      </button>
    </div>
  );
}
