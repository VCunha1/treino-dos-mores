import { cn } from "@/lib/utils";

export function Avatar({ name, url, size = 40, className }: { name: string; url?: string | null; size?: number; className?: string }) {
  const initials = (name || "?")
    .replace(/^\[TESTE\]\s*/, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/40 bg-surface font-display font-semibold text-primary", className)}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL assinada de curta duração do Supabase Storage
        <img src={url} alt={name} className="size-full object-cover" />
      ) : (
        initials || "?"
      )}
    </span>
  );
}
