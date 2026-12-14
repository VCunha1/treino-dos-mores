/**
 * Máquina de estados do temporizador de descanso. Baseada em horários absolutos
 * (endsAt), e não em contagem de ticks: continua correta após recarregar a página,
 * trocar de aba ou sincronizar entre dispositivos.
 */
export type TimerState = {
  durationSeconds: number;
  /** ISO do término quando rodando; null se parado/pausado */
  endsAt: string | null;
  /** segundos restantes quando pausado; null caso contrário */
  pausedRemaining: number | null;
};

export const idleTimer = (durationSeconds: number): TimerState => ({ durationSeconds, endsAt: null, pausedRemaining: null });

export function timerStatus(t: TimerState, now = Date.now()): "idle" | "running" | "paused" | "done" {
  if (t.pausedRemaining !== null) return "paused";
  if (!t.endsAt) return "idle";
  return new Date(t.endsAt).getTime() <= now ? "done" : "running";
}

export function remainingSeconds(t: TimerState, now = Date.now()): number {
  if (t.pausedRemaining !== null) return t.pausedRemaining;
  if (!t.endsAt) return t.durationSeconds;
  return Math.max(0, Math.ceil((new Date(t.endsAt).getTime() - now) / 1000));
}

export function startTimer(t: TimerState, now = Date.now(), durationSeconds = t.durationSeconds): TimerState {
  const d = clampDuration(durationSeconds);
  return { durationSeconds: d, endsAt: new Date(now + d * 1000).toISOString(), pausedRemaining: null };
}

export function pauseTimer(t: TimerState, now = Date.now()): TimerState {
  if (timerStatus(t, now) !== "running") return t;
  return { ...t, endsAt: null, pausedRemaining: remainingSeconds(t, now) };
}

export function resumeTimer(t: TimerState, now = Date.now()): TimerState {
  if (t.pausedRemaining === null) return t;
  return { ...t, endsAt: new Date(now + t.pausedRemaining * 1000).toISOString(), pausedRemaining: null };
}

export function resetTimer(t: TimerState): TimerState {
  return idleTimer(t.durationSeconds);
}

/** Ajusta a duração (+/- segundos). Se estiver rodando ou pausado, ajusta o restante. */
export function adjustTimer(t: TimerState, deltaSeconds: number, now = Date.now()): TimerState {
  const status = timerStatus(t, now);
  const durationSeconds = clampDuration(t.durationSeconds + deltaSeconds);
  if (status === "running") {
    const remaining = Math.max(1, remainingSeconds(t, now) + deltaSeconds);
    return { durationSeconds, endsAt: new Date(now + remaining * 1000).toISOString(), pausedRemaining: null };
  }
  if (status === "paused") {
    return { durationSeconds, endsAt: null, pausedRemaining: Math.max(1, (t.pausedRemaining ?? 0) + deltaSeconds) };
  }
  return { durationSeconds, endsAt: null, pausedRemaining: null };
}

function clampDuration(s: number) {
  return Math.min(3600, Math.max(5, Math.round(s)));
}
