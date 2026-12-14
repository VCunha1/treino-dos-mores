const tz = "America/Sao_Paulo";

export function formatDate(value: string | Date, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" }) {
  const d = typeof value === "string" ? new Date(value.length === 10 ? `${value}T12:00:00` : value) : value;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: tz, ...opts }).format(d);
}

export function formatDateLong(value: string | Date) {
  return formatDate(value, { weekday: "long", day: "numeric", month: "long" });
}

export function formatTime(value: string | Date) {
  return formatDate(value, { hour: "2-digit", minute: "2-digit" });
}

export function formatKg(value: number | string | null | undefined, digits = 1) {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  return `${n.toLocaleString("pt-BR", { maximumFractionDigits: digits })} kg`;
}

export function formatVolume(value: number | string | null | undefined) {
  const n = Number(value ?? 0);
  if (n >= 1000) return `${(n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} t`;
  return `${n.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} kg`;
}

export function formatDuration(seconds: number | null | undefined) {
  if (!seconds || seconds < 0) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m.toString().padStart(2, "0")}min` : `${m} min`;
}

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

export function firstName(name: string | null | undefined) {
  return (name ?? "").replace(/^\[TESTE\]\s*/, "").split(/\s+/)[0] || "";
}

/** Data (YYYY-MM-DD) no fuso de São Paulo. */
export function todayISO(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
}

export function weekdaySP(now = new Date()) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
}

/** Converte um timestamp ISO na data (YYYY-MM-DD) do fuso de São Paulo. */
export function dateSP(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
}

/** Variação percentual com sinal, ex.: "+12%". */
export function formatPercent(value: number | null) {
  if (value === null) return "—";
  return `${value > 0 ? "+" : ""}${Math.round(value)}%`;
}

/** Tempo relativo curto em português ("agora", "há 5 min", "há 2 h", "ontem", "12 dez"). */
export function formatRelative(iso: string, now = new Date()) {
  const diff = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return "agora";
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `há ${Math.floor(diff / 3600)} h`;
  if (diff < 172800) return "ontem";
  return formatDate(iso).replace(".", "");
}

/** Maiúscula só na primeira letra ("dezembro de 2026" → "Dezembro de 2026"). */
export function capitalizeFirst(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
