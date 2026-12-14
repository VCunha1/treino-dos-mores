import { describe, expect, it } from "vitest";
import { comparePeriods, monthGrid, parseMonth, parsePeriod, periodRange, shiftMonth, summarize, timeline } from "@/lib/stats/period";
import { goalProgress } from "@/lib/stats/goals";

describe("períodos", () => {
  it("calcula intervalo atual e anterior de mesmo tamanho", () => {
    const r = periodRange("4s", "2026-12-14");
    expect(r).toMatchObject({ from: "2026-11-17", to: "2026-12-14", prevTo: "2026-11-16", prevFrom: "2026-10-20", bucket: "week" });
  });

  it("valida o parâmetro de período e de mês", () => {
    expect(parsePeriod("12m")).toBe("12m");
    expect(parsePeriod("x")).toBe("3m");
    expect(parseMonth("2026-13", "2026-12")).toBe("2026-12");
    expect(parseMonth("2026-02", "2026-12")).toBe("2026-02");
  });

  it("resume e compara com o período anterior em percentual", () => {
    const r = periodRange("4s", "2026-12-14");
    const points = [
      { date: "2026-12-10", volume: 1000, joint: true },
      { date: "2026-12-01", volume: 1000 },
      { date: "2026-11-01", volume: 1000 }, // período anterior
    ];
    const c = comparePeriods(points, r);
    expect(c.current.sessions).toBe(2);
    expect(c.current.jointSessions).toBe(1);
    expect(c.previous.sessions).toBe(1);
    expect(c.sessionsChange).toBe(100);
    expect(c.volumeChange).toBe(100);
    expect(summarize([], r.from, r.to).consistency).toBe(0);
  });

  it("linha do tempo preenche semanas vazias", () => {
    const r = periodRange("4s", "2026-12-14");
    const t = timeline([{ date: "2026-12-14", volume: 500 }], r);
    expect(t.length).toBeGreaterThanOrEqual(4);
    expect(t.at(-1)).toEqual({ key: "2026-12-14", sessions: 1, volume: 500 });
    expect(t.slice(0, -1).every((b) => b.sessions === 0)).toBe(true);
  });

  it("grade do mês começa na segunda-feira", () => {
    const g = monthGrid("2026-12"); // 1/12/2026 é terça
    expect(g[0][0]).toBeNull();
    expect(g[0][1]).toBe("2026-12-01");
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});

describe("metas", () => {
  const ctx = {
    today: "2026-12-14",
    sessions: [
      { date: "2026-12-14", volume: 2000, joint: true },
      { date: "2026-12-02", volume: 1000 },
      { date: "2026-11-30", volume: 9999 },
    ],
    bestLoad: new Map([["ex1", 50]]),
  };
  const base = { manual_progress: null, exercise_id: null, unit: null };

  it("usa dados reais conforme a métrica", () => {
    expect(goalProgress({ ...base, metric: "weekly_sessions", target_value: 3 }, ctx)).toMatchObject({ current: 1, percent: 33 });
    expect(goalProgress({ ...base, metric: "monthly_sessions", target_value: 2 }, ctx)).toMatchObject({ current: 2, reached: true, percent: 100 });
    expect(goalProgress({ ...base, metric: "monthly_volume", target_value: 6000 }, ctx)).toMatchObject({ current: 3000, percent: 50 });
    expect(goalProgress({ ...base, metric: "joint_sessions_month", target_value: 4 }, ctx).current).toBe(1);
    expect(goalProgress({ ...base, metric: "exercise_max_load", exercise_id: "ex1", target_value: 60 }, ctx)).toMatchObject({ current: 50, unit: "kg" });
    expect(goalProgress({ ...base, metric: "custom", manual_progress: 7, unit: "km", target_value: 10 }, ctx)).toMatchObject({ current: 7, unit: "km", percent: 70 });
  });
});
