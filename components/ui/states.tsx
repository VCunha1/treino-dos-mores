import * as React from "react";
import { AlertTriangle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center rounded-[var(--radius-lg)] border border-dashed border-border px-6 py-10 text-center", className)}>
      <span className="mb-3 inline-flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-6" />
      </span>
      <h3 className="font-display text-lg font-semibold uppercase tracking-wide">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "Algo deu errado", description, action }: { title?: string; description?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-lg)] border border-danger/30 bg-danger/5 px-6 py-8 text-center" role="alert">
      <AlertTriangle className="mb-2 size-7 text-danger" />
      <h3 className="font-semibold">{title}</h3>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "warning" | "success"; children: React.ReactNode; className?: string }) {
  const tones = {
    info: "border-border bg-surface text-muted",
    warning: "border-warning/30 bg-warning/10 text-[#e8b26a]",
    success: "border-success/30 bg-success/10 text-success",
  };
  return <div className={cn("rounded-[var(--radius-md)] border px-3.5 py-3 text-sm", tones[tone], className)}>{children}</div>;
}
