import "server-only";
import { getStartableDays } from "./plans";
import type { StartableDay } from "@/features/workout/start-picker";
import { firstName } from "@/utils/format";

export async function getStartableDayList(opts: { includePartner: boolean }) {
  const { viewer, plans } = await getStartableDays();
  const partnerName = viewer.couple?.partner ? firstName(viewer.couple.partner.displayName) : "Par";
  const days: StartableDay[] = plans
    .filter((p) => opts.includePartner || p.owner_id === viewer.id)
    .flatMap((p) =>
      p.workout_plan_days.map((d) => ({
        id: d.id,
        name: d.name,
        focus: d.focus,
        weekdays: d.weekdays,
        exerciseCount: d.workout_plan_exercises[0]?.count ?? 0,
        planTitle: p.title,
        ownerLabel: p.owner_id === viewer.id ? null : `Plano de ${partnerName}`,
      })),
    );
  return { viewer, days };
}
