import type { Metadata } from "next";
import Link from "next/link";
import { ListChecks } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { CreatePlanDialog } from "@/features/plans/create-plan-dialog";
import { PlanCard } from "@/features/plans/plan-card";
import { getPlansOverview, type PlanSummary } from "@/services/plans";
import { firstName } from "@/utils/format";

export const metadata: Metadata = { title: "Meu planejamento" };

function PlanList({ plans }: { plans: PlanSummary[] }) {
  const active = plans.filter((p) => p.status === "active");
  const archived = plans.filter((p) => p.status === "archived");
  return (
    <div className="grid gap-2">
      {active.map((p) => <PlanCard key={p.id} plan={p} />)}
      {archived.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer py-2 text-sm text-muted">Arquivados ({archived.length})</summary>
          <div className="grid gap-2">{archived.map((p) => <PlanCard key={p.id} plan={p} />)}</div>
        </details>
      )}
    </div>
  );
}

export default async function Page() {
  const { viewer, mine, partner } = await getPlansOverview();
  const partnerInfo = viewer.couple?.partner;
  const isAdmin = viewer.couple?.role === "admin";
  const owners = [{ id: viewer.id, label: "Para mim" }];
  if (isAdmin && partnerInfo) owners.push({ id: partnerInfo.id, label: `Para ${firstName(partnerInfo.displayName)}` });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Planejamento" description="Divisões, dias e exercícios." actions={<CreatePlanDialog owners={owners} defaultOwner={viewer.id} />} />
      <section className="mb-8">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted">Meus planejamentos</h2>
        {mine.length === 0 ? (
          <EmptyState icon={ListChecks} title="Nenhum planejamento ainda" description="Crie seu primeiro planejamento para começar a registrar treinos." />
        ) : (
          <PlanList plans={mine} />
        )}
      </section>
      {partnerInfo && (
        <section>
          <h2 className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-muted">Planejamentos de {firstName(partnerInfo.displayName)}</h2>
          <p className="mb-3 text-xs text-subtle">
            {isAdmin ? "Como administrador(a), você pode criar e editar estes planos." : "Somente visualização, conforme o que seu par compartilha."}
          </p>
          {partner.length === 0 ? (
            <p className="rounded-[var(--radius-md)] border border-dashed border-border p-4 text-sm text-muted">
              {isAdmin ? "Nenhum planejamento criado. Use \"Novo\" e escolha \"Para " + firstName(partnerInfo.displayName) + "\"." : "Nada compartilhado no momento."}
            </p>
          ) : (
            <PlanList plans={partner} />
          )}
        </section>
      )}
      {!viewer.couple && (
        <p className="mt-6 text-center text-sm text-muted">
          Quer organizar os treinos do seu par? <Link href="/casal" className="text-primary">Vincule as contas</Link>.
        </p>
      )}
      <div className="mt-6 text-center">
        <Button asChild variant="link"><Link href="/exercicios">Ver biblioteca de exercícios</Link></Button>
      </div>
    </div>
  );
}
