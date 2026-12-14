"use client";
import { useId, type ReactNode } from "react";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
  type TooltipContentProps,
} from "recharts";

const GRID = "#343434";
const AXIS_TEXT = "#A3A3A3";
const SURFACE = "#272727";

export type Series = { key: string; name: string; color: string };

/** Formatos nomeados (strings podem ser passadas de Server Components; funções não). */
export type ValueFormat = "number" | "kg" | "volume";
const FORMATTERS: Record<ValueFormat, (v: number) => string> = {
  number: (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }),
  kg: (v) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} kg`,
  volume: (v) => `${Math.round(v).toLocaleString("pt-BR")} kg`,
};
type Row = { label: string; [k: string]: string | number | null };

function compact(n: number) {
  if (Math.abs(n) >= 10_000) return `${Math.round(n / 1000).toLocaleString("pt-BR")} mil`;
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

function ChartTooltip({ active, payload, label, format }: TooltipContentProps<number, string> & { format: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-foreground">{label}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-muted">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-semibold text-foreground tabular-nums">{p.value === null || p.value === undefined ? "—" : format(Number(p.value))}</span>
        </p>
      ))}
    </div>
  );
}

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

/** Visão em tabela: acessível e sem depender de cor. */
function DataTable({ rows, series, format, caption }: { rows: Row[]; series: Series[]; format: (v: number) => string; caption: string }) {
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer py-1 font-semibold text-muted hover:text-foreground">Ver em tabela</summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-[var(--radius-md)] border border-border">
        <table className="w-full text-left">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-surface text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Período</th>
              {series.map((s) => <th key={s.key} className="px-3 py-2 text-right font-medium">{s.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-border/60">
                <td className="px-3 py-1.5 text-muted">{r.label}</td>
                {series.map((s) => (
                  <td key={s.key} className="px-3 py-1.5 text-right tabular-nums">
                    {r[s.key] === null || r[s.key] === undefined ? "—" : format(Number(r[s.key]))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function ChartFrame({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <figure className="rounded-[var(--radius-lg)] border border-border/70 bg-card p-4">
      <figcaption className="mb-3">
        <p className="font-semibold">{title}</p>
        {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
      </figcaption>
      {children}
    </figure>
  );
}

export function ColumnChart({
  rows, series, valueFormat = "number", height = 200, caption, integer = false,
}: { rows: Row[]; series: Series[]; valueFormat?: ValueFormat; height?: number; caption: string; integer?: boolean }) {
  const format = FORMATTERS[valueFormat];
  const id = useId();
  const empty = rows.every((r) => series.every((s) => !Number(r[s.key])));
  return (
    <div>
      <Legend series={series} />
      <div style={{ height }} role="img" aria-label={caption} aria-describedby={id}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -12 }} barGap={2} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
            <XAxis dataKey="label" tick={{ fill: AXIS_TEXT, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={12} />
            <YAxis tick={{ fill: AXIS_TEXT, fontSize: 11 }} tickLine={false} axisLine={false} width={44} allowDecimals={!integer} tickFormatter={compact} />
            <Tooltip cursor={{ fill: "rgba(245,245,245,0.06)" }} content={(p) => <ChartTooltip {...(p as TooltipContentProps<number, string>)} format={format} />} />
            {series.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {empty && <p className="mt-1 text-center text-xs text-subtle">Sem treinos registrados neste período.</p>}
      <p id={id} className="sr-only">{caption}. Use “Ver em tabela” para os valores.</p>
      <DataTable rows={rows} series={series} format={format} caption={caption} />
    </div>
  );
}

export function TrendLine({
  rows, series, valueFormat = "number", height = 200, caption,
}: { rows: Row[]; series: Series[]; valueFormat?: ValueFormat; height?: number; caption: string }) {
  const format = FORMATTERS[valueFormat];
  return (
    <div>
      <Legend series={series} />
      <div style={{ height }} role="img" aria-label={caption}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
            <XAxis dataKey="label" tick={{ fill: AXIS_TEXT, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={16} />
            <YAxis tick={{ fill: AXIS_TEXT, fontSize: 11 }} tickLine={false} axisLine={false} width={44} domain={["auto", "auto"]} tickFormatter={compact} />
            <Tooltip cursor={{ stroke: AXIS_TEXT, strokeWidth: 1 }} content={(p) => <ChartTooltip {...(p as TooltipContentProps<number, string>)} format={format} />} />
            {series.map((s) => (
              <Line
                key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2}
                strokeLinecap="round" strokeLinejoin="round" connectNulls isAnimationActive={false}
                dot={{ r: 4, fill: s.color, stroke: SURFACE, strokeWidth: 2 }}
                activeDot={{ r: 6, fill: s.color, stroke: SURFACE, strokeWidth: 2 }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DataTable rows={rows} series={series} format={format} caption={caption} />
    </div>
  );
}
