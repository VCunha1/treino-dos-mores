/** Cálculos de treino puros e testáveis. */

export type SetLike = { reps: number | null; load_kg: number | null; completed: boolean };

export function setVolume(s: SetLike) {
  return s.completed ? (s.reps ?? 0) * (s.load_kg ?? 0) : 0;
}

export function totalVolume(sets: SetLike[]) {
  return sets.reduce((acc, s) => acc + setVolume(s), 0);
}

/** 1RM estimado (Epley). Só faz sentido entre 1 e 12 repetições. */
export function estimated1RM(loadKg: number, reps: number): number | null {
  if (!(loadKg > 0) || reps < 1 || reps > 12) return null;
  if (reps === 1) return round2(loadKg);
  return round2(loadKg * (1 + reps / 30));
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Variação percentual; null quando não há base de comparação. */
export function percentChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return round2(((current - previous) / previous) * 100);
}

/** Início da semana (segunda-feira) em YYYY-MM-DD para uma data YYYY-MM-DD. */
export function weekStart(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export function monthKey(isoDate: string) {
  return isoDate.slice(0, 7);
}

export function addDays(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Agrupa valores por chave (semana/mês), preenchendo períodos vazios entre o início e o fim. */
export function bucketize<T>(
  items: T[],
  dateOf: (t: T) => string,
  valueOf: (t: T) => number,
  mode: "week" | "month",
  fromISO: string,
  toISO: string,
): { key: string; value: number }[] {
  const keyOf = mode === "week" ? weekStart : monthKey;
  const buckets = new Map<string, number>();
  let cursor = keyOf(fromISO);
  const end = keyOf(toISO);
  let guard = 0;
  while (cursor <= end && guard++ < 520) {
    buckets.set(cursor, 0);
    cursor = mode === "week" ? addDays(cursor, 7) : nextMonth(cursor);
  }
  for (const it of items) {
    const k = keyOf(dateOf(it));
    if (buckets.has(k)) buckets.set(k, (buckets.get(k) ?? 0) + valueOf(it));
  }
  return [...buckets.entries()].map(([key, value]) => ({ key, value: round2(value) }));
}

function nextMonth(key: string) {
  const [y, m] = key.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** Sequência atual de semanas consecutivas com pelo menos `minPerWeek` treinos. */
export function weeklyStreak(trainingDates: string[], todayISO: string, minPerWeek = 1): number {
  const counts = new Map<string, number>();
  for (const d of trainingDates) counts.set(weekStart(d), (counts.get(weekStart(d)) ?? 0) + 1);
  let week = weekStart(todayISO);
  let streak = 0;
  // a semana atual conta se já tiver atingido o mínimo; senão começa da anterior
  if ((counts.get(week) ?? 0) < minPerWeek) week = addDays(week, -7);
  while ((counts.get(week) ?? 0) >= minPerWeek) {
    streak++;
    week = addDays(week, -7);
  }
  return streak;
}

/** Consistência: % de semanas do período com pelo menos um treino. */
export function consistency(trainingDates: string[], fromISO: string, toISO: string): number {
  const weeks = bucketize(trainingDates, (d) => d, () => 1, "week", fromISO, toISO);
  if (weeks.length === 0) return 0;
  return Math.round((weeks.filter((w) => w.value > 0).length / weeks.length) * 100);
}
