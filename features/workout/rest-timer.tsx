"use client";
import { useEffect, useRef } from "react";
import { Minus, Pause, Play, Plus, RotateCcw, SkipForward, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";
import {
  adjustTimer, pauseTimer, remainingSeconds, resetTimer, resumeTimer, startTimer, timerStatus, type TimerState,
} from "@/lib/workout/timer";
import { formatClock } from "@/utils/format";
import { playBeep, primeAudio, vibrate } from "./feedback";

export function RestTimer({
  timer,
  onChange,
  onFinish,
  onSkip,
  soundEnabled,
  onToggleSound,
  vibrationEnabled,
  label = "Descanso",
  compact,
}: {
  timer: TimerState;
  onChange: (t: TimerState) => void;
  onFinish?: () => void;
  onSkip?: () => void;
  soundEnabled: boolean;
  onToggleSound?: () => void;
  vibrationEnabled: boolean;
  label?: string;
  compact?: boolean;
}) {
  const now = useNow(250, timer.endsAt !== null && timer.pausedRemaining === null);
  // Antes da hidratação (now === null) não há relógio: mostra o estado estático.
  const status = now === null ? (timer.pausedRemaining !== null ? "paused" : timer.endsAt ? "running" : "idle") : timerStatus(timer, now);
  const remaining = now === null ? (timer.pausedRemaining ?? timer.durationSeconds) : remainingSeconds(timer, now);
  const done = status === "done" || (status === "running" && remaining === 0);
  const firedFor = useRef<string | null>(null);

  useEffect(() => {
    if (done && timer.endsAt && firedFor.current !== timer.endsAt) {
      firedFor.current = timer.endsAt;
      if (soundEnabled) playBeep();
      if (vibrationEnabled) vibrate();
      onFinish?.();
    }
  }, [done, timer.endsAt, soundEnabled, vibrationEnabled, onFinish]);

  const progress = timer.durationSeconds > 0 ? 1 - remaining / timer.durationSeconds : 0;

  return (
    <div
      className={cn(
        "rounded-[var(--radius-lg)] border bg-surface p-3 transition-colors",
        done ? "border-success/50 bg-success/10" : status === "running" ? "border-primary/50" : "border-border",
      )}
      role="timer"
      aria-live={done ? "assertive" : "off"}
    >
      <div className="flex items-center gap-3">
        <div className="relative size-16 shrink-0">
          <svg viewBox="0 0 36 36" className="size-16 -rotate-90">
            <circle cx="18" cy="18" r="16" fill="none" stroke="#343434" strokeWidth="3" />
            <circle
              cx="18" cy="18" r="16" fill="none" strokeWidth="3" strokeLinecap="round"
              stroke={done ? "#5FA777" : "#E5AE36"}
              strokeDasharray={`${Math.max(0, Math.min(1, progress)) * 100.5} 100.5`}
              className="transition-[stroke-dasharray] duration-300"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-display text-lg font-bold tabular-nums">
            {formatClock(remaining)}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">{label}</p>
          <p className={cn("font-display text-xl font-semibold uppercase", done ? "text-success" : status === "running" ? "text-primary" : "")}>
            {done ? "Bora pra próxima!" : status === "running" ? "Descansando" : status === "paused" ? "Pausado" : `${timer.durationSeconds}s`}
          </p>
        </div>
        {onToggleSound && (
          <Button variant="ghost" size="icon-sm" onClick={() => { primeAudio(); onToggleSound(); }} aria-label={soundEnabled ? "Desativar som" : "Ativar som"}>
            {soundEnabled ? <Volume2 /> : <VolumeX />}
          </Button>
        )}
      </div>
      {!compact && (
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => onChange(adjustTimer(timer, -15))} aria-label="Diminuir 15 segundos"><Minus />15</Button>
          {status === "running" ? (
            <Button size="sm" onClick={() => onChange(pauseTimer(timer))} aria-label="Pausar"><Pause /></Button>
          ) : status === "paused" ? (
            <Button size="sm" onClick={() => onChange(resumeTimer(timer))} aria-label="Retomar"><Play /></Button>
          ) : (
            <Button size="sm" onClick={() => { primeAudio(); onChange(startTimer(timer)); }} aria-label="Iniciar descanso"><Play /></Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => onChange(adjustTimer(timer, 15))} aria-label="Aumentar 15 segundos"><Plus />15</Button>
          <Button variant="secondary" size="sm" onClick={() => onChange(resetTimer(timer))} aria-label="Reiniciar"><RotateCcw /></Button>
          <Button variant="secondary" size="sm" onClick={() => (onSkip ? onSkip() : onChange(resetTimer(timer)))} aria-label="Encerrar descanso"><SkipForward /></Button>
        </div>
      )}
    </div>
  );
}
