import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { GoalsSection, type GoalCardData } from "@/features/goals/goals-board";
import { getGoalsPage, type GoalView } from "@/services/goals";
import { firstName } from "@/utils/format";

export const metadata: Metadata = { title: "Metas" };

const toCard = (g: GoalView): GoalCardData => ({
  id: g.id,
  title: g.title,
  description: g.description,
  scope: g.scope as "individual" | "couple",
  metric: g.metric,
  exercise_id: g.exercise_id,
  exerciseName: g.exerciseName,
  target_value: g.target_value,
  manual_progress: g.manual_progress,
  unit: g.unit,
  deadline: g.deadline,
  status: g.status,
  achieved_at: g.achieved_at,
  editable: g.editable,
  progress: g.progress,
});

export default async function Page() {
  const d = await getGoalsPage();
  const partner = d.viewer.couple?.partner ?? null;
  const partnerName = partner ? firstName(partner.displayName) : "";
  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <PageHeader className="mb-0" title="Metas" description="Objetivos com progresso calculado a partir dos seus treinos reais." />
      <GoalsSection
        title="Minhas metas"
        goals={d.mine.map(toCard)}
        scope="individual"
        hasCouple={!!partner}
        emptyText="Crie uma meta de frequência, volume ou carga em um exercício."
      />
      {partner && (
        <GoalsSection
          title="Metas do casal"
          description="Visíveis e editáveis pelos dois."
          goals={d.couple.map(toCard)}
          scope="couple"
          hasCouple
          emptyText="Ex.: treinar juntos 8 vezes no mês."
        />
      )}
      {partner && d.partner.length > 0 && (
        <GoalsSection
          title={`Metas de ${partnerName}`}
          description={`Compartilhadas por ${partnerName}. Apenas visualização.`}
          goals={d.partner.map(toCard)}
          scope="individual"
          hasCouple
          canCreate={false}
          emptyText=""
        />
      )}
    </div>
  );
}
