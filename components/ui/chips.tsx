"use client";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function ChipGroup<T extends string | number>({
  options,
  value,
  onChange,
  multiple = true,
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T[];
  onChange: (next: T[]) => void;
  multiple?: boolean;
  ariaLabel?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={ariaLabel}>
      {options.map((o) => {
        const active = value.includes(o.value);
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={active}
            onClick={() => {
              if (multiple) onChange(active ? value.filter((v) => v !== o.value) : [...value, o.value]);
              else onChange(active ? [] : [o.value]);
            }}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
              active ? "border-primary bg-primary/15 text-primary" : "border-border bg-surface text-muted hover:text-foreground",
            )}
          >
            {active && <Check className="size-3.5" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
