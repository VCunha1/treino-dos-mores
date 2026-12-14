import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-9", className)} aria-hidden>
      <rect width="64" height="64" rx="14" fill="#202020" />
      <path d="M14 40V24h5v16h-5zm31 0V24h5v16h-5zM20 29h24v6H20z" fill="#E5AE36" />
      <path d="M9 28h4v8H9zm42 0h4v8h-4z" fill="#B98625" />
    </svg>
  );
}

export function BrandLockup({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <BrandMark />
      <div className="leading-none">
        <p className="font-display text-xl font-bold uppercase tracking-[0.08em]">
          Treino <span className="text-primary">dos Mores</span>
        </p>
      </div>
    </div>
  );
}

export const SLOGAN = "Juntos na rotina, mais fortes na evolução.";
