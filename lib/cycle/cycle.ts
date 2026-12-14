// Funções puras do Cycle Sync (sem acesso a dados). Previsões são ESTIMATIVAS:
// não há cálculo de ovulação, fertilidade ou contracepção.

export const SYMPTOMS = {
  cramps: "Cólica",
  lower_back_pain: "Dor lombar",
  bloating: "Inchaço",
  headache: "Dor de cabeça",
  fatigue: "Cansaço",
  breast_tenderness: "Sensibilidade nas mamas",
  mood_changes: "Alterações de humor",
  other: "Outro",
} as const;
export type SymptomKey = keyof typeof SYMPTOMS;
export const SYMPTOM_KEYS = Object.keys(SYMPTOMS) as SymptomKey[];

export const INTENSITY = { 1: "Leve", 2: "Moderada", 3: "Intensa" } as const;
export const ENERGY = { 1: "Muito baixa", 2: "Baixa", 3: "Moderada", 4: "Boa", 5: "Muito boa" } as const;

export const REGULARITY = { regular: "Regular", irregular: "Irregular", unsure: "Não sei" } as const;

export const PHASE_LABEL: Record<string, string> = {
  menstruation_logged: "Menstruação registrada",
  period_expected_soon: "Menstruação estimada para os próximos dias",
  outside_period: "Fora do período menstrual",
  unknown: "Sem registros suficientes",
};

export const ENERGY_SUMMARY_LABEL: Record<string, string> = { low: "Baixa", moderate: "Moderada", good: "Boa" };

export const SHARE_PERMISSIONS = {
  share_estimated_phase: {
    label: "Fase estimada",
    hint: "Se há menstruação registrada agora ou prevista para os próximos dias.",
  },
  share_next_period_prediction: {
    label: "Previsão da próxima menstruação",
    hint: "Data estimada e margem. Só aparece quando há dados regulares suficientes.",
  },
  share_symptoms: {
    label: "Sintomas recentes",
    hint: "Sintomas e intensidade dos últimos 3 dias. Nunca as suas observações.",
  },
  share_energy_summary: {
    label: "Resumo de disposição",
    hint: "Baixa, moderada ou boa, a partir do registro mais recente (últimos 3 dias).",
  },
} as const;
export type SharePermission = keyof typeof SHARE_PERMISSIONS;

export const PERMISSION_LABEL: Record<string, string> = {
  module_enabled: "Cycle Sync ativado",
  allow_ai_usage: "Uso pelo AI Coach",
  ...Object.fromEntries(Object.entries(SHARE_PERMISSIONS).map(([k, v]) => [k, `Compartilhar: ${v.label.toLowerCase()}`])),
};

export type CycleOverview = {
  cycles_logged: number;
  intervals_count: number;
  average_cycle_length: number | null;
  min_cycle_length: number | null;
  max_cycle_length: number | null;
  average_period_length: number | null;
  last_period_start: string | null;
  last_period_end: string | null;
  period_ongoing: boolean;
  prediction_reliable: boolean;
  predicted_next_start: string | null;
  prediction_window_days: number | null;
  estimated_phase: string;
  user_reported_irregular: boolean;
};

export type PartnerCycleView = {
  shared: string[];
  estimated_phase?: string;
  prediction_reliable?: boolean;
  predicted_next_start?: string | null;
  prediction_window_days?: number | null;
  recent_symptoms?: Record<string, number>;
  energy_summary?: string | null;
};

const DAY = 86_400_000;
export function addDays(iso: string, n: number) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}
export function diffDays(a: string, b: string) {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY);
}

/** Normaliza o jsonb de sintomas (descarta chaves/intensidades inválidas). */
export function parseSymptoms(value: unknown): Partial<Record<SymptomKey, 1 | 2 | 3>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Partial<Record<SymptomKey, 1 | 2 | 3>> = {};
  for (const [k, v] of Object.entries(value)) {
    if (k in SYMPTOMS && (v === 1 || v === 2 || v === 3)) out[k as SymptomKey] = v;
  }
  return out;
}

export type DayMark = { period?: boolean; predicted?: boolean; log?: boolean };

/**
 * Marca os dias de um mês: menstruação registrada, janela ESTIMADA da próxima
 * menstruação e dias com registro de sintomas/disposição.
 * Período sem data de fim: usa a duração média registrada (ou 5 dias), limitado a hoje.
 */
export function cycleMonthMarks(input: {
  month: string; // YYYY-MM
  today: string;
  cycles: { period_start: string; period_end: string | null }[];
  logDates: string[];
  overview: Pick<CycleOverview, "prediction_reliable" | "predicted_next_start" | "prediction_window_days" | "average_period_length"> | null;
}): Record<string, DayMark> {
  const { month, today, cycles, logDates, overview } = input;
  const marks: Record<string, DayMark> = {};
  const inMonth = (d: string) => d.startsWith(month);
  const mark = (d: string, key: keyof DayMark) => {
    if (!inMonth(d)) return;
    (marks[d] ??= {})[key] = true;
  };
  const fallbackLen = Math.max(1, Math.round(overview?.average_period_length ?? 5));

  for (const c of cycles) {
    let end = c.period_end ?? addDays(c.period_start, fallbackLen - 1);
    if (!c.period_end && end > today) end = today < c.period_start ? c.period_start : today;
    for (let d = c.period_start; d <= end; d = addDays(d, 1)) mark(d, "period");
  }
  for (const d of logDates) mark(d, "log");

  if (overview?.prediction_reliable && overview.predicted_next_start) {
    const w = overview.prediction_window_days ?? 2;
    for (let d = addDays(overview.predicted_next_start, -w); d <= addDays(overview.predicted_next_start, w); d = addDays(d, 1)) {
      if (d >= today && !marks[d]?.period) mark(d, "predicted");
    }
  }
  return marks;
}
