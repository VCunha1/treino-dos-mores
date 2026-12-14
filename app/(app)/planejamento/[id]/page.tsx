import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PlanEditor } from "@/features/plans/plan-editor";
import { createClient } from "@/lib/supabase/server";
import { getPlanDetail } from "@/services/plans";

export const metadata: Metadata = { title: "Editor de treino" };

export default async function Page(props: PageProps<"/planejamento/[id]">) {
  const { id } = await props.params;
  const { viewer, plan, days, canManage, ownerName } = await getPlanDetail(id);
  const supabase = await createClient();
  const { data: prefs } = await supabase.from("user_preferences").select("default_rest_seconds").eq("user_id", viewer.id).single();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/planejamento" className="-ml-1 mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
        <ChevronLeft className="size-4" /> Planejamentos
      </Link>
      <PlanEditor
        key={plan.updated_at}
        plan={plan}
        initialDays={days}
        canManage={canManage}
        isOwn={plan.owner_id === viewer.id}
        ownerName={ownerName}
        defaultRest={prefs?.default_rest_seconds ?? 90}
      />
    </div>
  );
}
