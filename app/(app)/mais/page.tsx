import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { secondaryNav } from "@/components/layout/nav-items";
import { getViewer } from "@/services/viewer";

export const metadata: Metadata = { title: "Mais" };

export default async function Page() {
  const viewer = await getViewer();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Mais" />
      <ul className="grid gap-2">
        {secondaryNav.map((item) => {
          const Icon = item.icon;
          const cycleOff = "cycle" in item && item.cycle && !viewer.cycleSyncEnabled;
          return (
            <li key={item.href}>
              <Link href={item.href} className="flex items-center gap-4 rounded-[var(--radius-lg)] border border-border/70 bg-card p-4 transition-colors hover:bg-card-hover">
                <span className="inline-flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{item.label}</span>
                  <span className="block truncate text-sm text-muted">{cycleOff ? "Desativado — toque para conhecer e ativar" : item.description}</span>
                </span>
                <ChevronRight className="size-5 text-subtle" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
