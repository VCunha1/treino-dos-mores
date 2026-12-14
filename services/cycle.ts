import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addDays, parseSymptoms, type CycleOverview, type PartnerCycleView } from "@/lib/cycle/cycle";
import { getViewer } from "@/services/viewer";

export type CyclePrefs = {
  module_enabled: boolean;
  share_estimated_phase: boolean;
  share_next_period_prediction: boolean;
  share_symptoms: boolean;
  share_energy_summary: boolean;
  allow_ai_usage: boolean;
};

/** Dados da própria usuária. RLS garante que só ela lê estas tabelas. */
export async function getCyclePage(month: string) {
  const viewer = await getViewer();
  const supabase = await createClient();
  const monthStart = `${month}-01`;
  const monthEnd = addDays(`${month}-01`, 31);

  const [prefs, overview, cycles, logs, monthLogs, audit, counts] = await Promise.all([
    supabase.from("cycle_sharing_preferences").select("module_enabled, share_estimated_phase, share_next_period_prediction, share_symptoms, share_energy_summary, allow_ai_usage").eq("user_id", viewer.id).single(),
    supabase.rpc("get_my_cycle_overview"),
    supabase.from("menstrual_cycles").select("id, period_start, period_end, perceived_regularity, notes").eq("user_id", viewer.id).order("period_start", { ascending: false }).limit(24),
    supabase.from("cycle_symptom_logs").select("id, log_date, symptoms, other_symptoms, energy_level, notes").eq("user_id", viewer.id).order("log_date", { ascending: false }).limit(14),
    supabase.from("cycle_symptom_logs").select("log_date").eq("user_id", viewer.id).gte("log_date", monthStart).lt("log_date", monthEnd),
    supabase.from("cycle_consent_audit").select("id, permission, previous_value, new_value, changed_at").eq("user_id", viewer.id).order("changed_at", { ascending: false }).limit(40),
    supabase.from("cycle_symptom_logs").select("id", { count: "exact", head: true }).eq("user_id", viewer.id),
  ]);
  if (prefs.error || overview.error || cycles.error || logs.error || monthLogs.error || audit.error) {
    throw new Error("Não foi possível carregar o Cycle Sync.");
  }

  return {
    viewer,
    prefs: prefs.data as CyclePrefs,
    overview: overview.data as unknown as CycleOverview | null,
    cycles: cycles.data ?? [],
    logs: (logs.data ?? []).map((l) => ({ ...l, symptoms: parseSymptoms(l.symptoms) })),
    monthLogDates: (monthLogs.data ?? []).map((l) => l.log_date),
    audit: audit.data ?? [],
    hasData: (cycles.data?.length ?? 0) > 0 || (counts.count ?? 0) > 0,
  };
}

/**
 * O que o par compartilhou. A função do banco confere o consentimento a cada
 * chamada e nunca devolve observações, histórico ou datas de registros.
 */
export async function getPartnerCycleView(): Promise<PartnerCycleView | null> {
  const viewer = await getViewer();
  if (!viewer.couple?.partner) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_partner_cycle_view");
  if (error || !data) return null;
  const view = data as unknown as PartnerCycleView;
  return view.shared?.length ? view : null;
}
