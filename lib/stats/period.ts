/** Períodos de análise e resumos de treino. Funções puras (datas YYYY-MM-DD). */
import { addDays, bucketize, consistency, percentChange, round2, weekStart } from "./metrics";

export const PERIODS = {
  "4s": { label: "4 semanas", days: 28, bucket: "week" },
  "3m": { label: "3 meses", days: 91, bucket: "week" },
  "6m": { label: "6 meses", days: 182, bucket: "month" },
  "12m": { label: "12 meses", days: 364, bucket: "month" },
} as const;
export type PeriodKey = keyof typeof PERIODS;

export function parsePeriod(value: string | string[] | undefined): PeriodKey {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v in PERIODS ? (v as PeriodKey) : "3m";
}

export type PeriodRange = {
  key: PeriodKey;
  from: string;
  to: string;
  /** período imediatamente anterior, de mesmo tamanho, para comparação */
  prevFrom: string;
  prevTo: string;
  bucket: "week" | "month";
};

export function periodRange(key: PeriodKey, today: string): PeriodRange {
  const { days, bucket } = PERIODS[key];
  const from = addDays(today, -(days - 1));
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(days - 1));
  return { key, from, to: today, prevFrom, prevTo, bucket };
}

/** Um treino concluído (de uma pessoa). */
export type SessionPoint = { date: string; volume: number; durationSeconds?: number; joint?: boolean };

export type PeriodSummary = {
  sessions: number;
  volume: number;
  durationSeconds: number;
  jointSessions: number;
  /** % de semanas do período com pelo menos um treino */
  consistency: number;
  /** média de treinos por semana */
  perWeek: number;
};

export function inRange(date: string, from: string, to: string) {
  return date >= from && date <= to;
}

export function summarize(points: SessionPoint[], from: string, to: string): PeriodSummary {
  const ps = points.filter((p) => inRange(p.date, from, to));
  const weeks = Math.max(1, bucketize([], () => from, () => 0, "week", from, to).length);
  return {
    sessions: ps.length,
    volume: round2(ps.reduce((n, p) => n + p.volume, 0)),
    durationSeconds: ps.reduce((n, p) => n + (p.durationSeconds ?? 0), 0),
    jointSessions: ps.filter((p) => p.joint).length,
    consistency: consistency(ps.map((p) => p.date), from, to),
    perWeek: round2(ps.length / weeks),
  };
}

export type Comparison = { current: PeriodSummary; previous: PeriodSummary; sessionsChange: number | null; volumeChange: number | null };

/** Compara o período com o anterior: variações percentuais (não valores absolutos). */
export function comparePeriods(points: SessionPoint[], r: PeriodRange): Comparison {
  const current = summarize(points, r.from, r.to);
  const previous = summarize(points, r.prevFrom, r.prevTo);
  return {
    current,
    previous,
    sessionsChange: percentChange(current.sessions, previous.sessions),
    volumeChange: percentChange(current.volume, previous.volume),
  };
}

/** Série temporal (semana ou mês) de treinos e volume no período. */
export function timeline(points: SessionPoint[], r: PeriodRange) {
  const ps = points.filter((p) => inRange(p.date, r.from, r.to));
  const sessions = bucketize(ps, (p) => p.date, () => 1, r.bucket, r.from, r.to);
  const volume = bucketize(ps, (p) => p.date, (p) => p.volume, r.bucket, r.from, r.to);
  return sessions.map((s, i) => ({ key: s.key, sessions: s.value, volume: volume[i].value }));
}

/** Dias (YYYY-MM-DD) da semana atual, de segunda a domingo. */
export function currentWeekDays(today: string) {
  const start = weekStart(today);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Grade de um mês (semanas começando na segunda), com null para dias de fora. */
export function monthGrid(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = segunda
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  const rows: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export function parseMonth(value: string | string[] | undefined, fallback: string) {
  const v = Array.isArray(value) ? value[0] : value;
  return v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : fallback;
}
