"use client";
import { useState } from "react";
import { ChartFrame, TrendLine } from "@/components/charts/charts";
import { SERIES_COLORS } from "@/lib/charts/colors";
import { NativeSelect } from "@/components/ui/input";
import type { ExerciseSeries } from "@/services/stats";
import { formatDate, formatKg, formatPercent } from "@/utils/format";
import { percentChange } from "@/lib/stats/metrics";

/** Evolução de carga de um exercício escolhido (carga máxima por treino). */
export function ExerciseProgress({ exercises }: { exercises: ExerciseSeries[] }) {
  const [id, setId] = useState(exercises[0]?.id ?? "");
  const ex = exercises.find((e) => e.id === id) ?? exercises[0];
  if (!ex) {
    return (
      <ChartFrame title="Evolução de cargas">
        <p className="py-6 text-center text-sm text-muted">Conclua treinos com carga registrada para ver a evolução por exercício.</p>
      </ChartFrame>
    );
  }
  const withLoad = ex.points.filter((p) => p.maxLoad !== null);
  const first = withLoad[0]?.maxLoad ?? null;
  const last = withLoad.at(-1)?.maxLoad ?? null;
  const change = first !== null && last !== null && withLoad.length > 1 ? percentChange(last, first) : null;
  const rows = ex.points.map((p) => ({ label: formatDate(p.date, { day: "2-digit", month: "short" }).replace(".", ""), maxLoad: p.maxLoad, e1rm: p.e1rm }));
  return (
    <ChartFrame
      title="Evolução de cargas"
      subtitle={change === null ? "Carga máxima por treino no período" : `Carga máxima: ${formatKg(first)} → ${formatKg(last)} (${formatPercent(change)})`}
    >
      <label className="mb-3 block">
        <span className="sr-only">Exercício</span>
        <NativeSelect value={ex.id} onChange={(e) => setId(e.target.value)}>
          {exercises.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.points.length})</option>)}
        </NativeSelect>
      </label>
      {withLoad.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Sem cargas registradas para este exercício no período.</p>
      ) : (
        <TrendLine
          rows={rows}
          series={[
            { key: "maxLoad", name: "Carga máxima", color: SERIES_COLORS.me },
            { key: "e1rm", name: "1RM estimado", color: SERIES_COLORS.partner },
          ]}
          valueFormat="kg"
          caption={`Carga máxima e 1RM estimado de ${ex.name} por treino`}
        />
      )}
    </ChartFrame>
  );
}
