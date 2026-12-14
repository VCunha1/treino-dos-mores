import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, HeartHandshake, History } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { getHistoryList } from "@/services/history";
import { formatDate, formatDuration, formatVolume } from "@/utils/format";

export const metadata: Metadata = { title: "Histórico" };

export default async function Page() {
  const { items } = await getHistoryList();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Histórico" description="Seus treinos concluídos." />
      {items.length === 0 ? (
        <EmptyState icon={History} title="Nenhum treino concluído" description="Finalize um treino para vê-lo aqui." action={<Button asChild><Link href="/treino">Começar treino</Link></Button>} />
      ) : (
        <ul className="grid gap-2">
          {items.map((i) => (
            <li key={i.session_id}>
              <Link href={`/historico/${i.session_id}`} className="flex items-center gap-4 rounded-[var(--radius-lg)] border border-border/70 bg-card p-4 transition-colors hover:bg-card-hover">
                <div className="w-12 shrink-0 text-center">
                  <p className="font-display text-2xl font-bold leading-none">{formatDate(i.finished_at!, { day: "2-digit" })}</p>
                  <p className="text-xs uppercase text-subtle">{formatDate(i.finished_at!, { month: "short" }).replace(".", "")}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-semibold">
                    {i.workout_sessions?.title}
                    {i.workout_sessions?.kind === "joint" && <Badge><HeartHandshake /> Juntos</Badge>}
                  </p>
                  <p className="text-sm text-muted">{formatVolume(i.total_volume_kg)} · {i.total_sets} séries · {formatDuration(i.duration_seconds)}</p>
                </div>
                <ChevronRight className="size-5 text-subtle" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
