import { describe, expect, it } from "vitest";
import { bucketize, consistency, estimated1RM, percentChange, totalVolume, weekStart, weeklyStreak } from "@/lib/stats/metrics";

describe("estatísticas", () => {
  it("volume considera apenas séries concluídas", () => {
    expect(totalVolume([
      { reps: 10, load_kg: 40, completed: true },
      { reps: 8, load_kg: 45, completed: true },
      { reps: 8, load_kg: 100, completed: false },
    ])).toBe(760);
  });

  it("1RM estimado (Epley) apenas entre 1 e 12 repetições", () => {
    expect(estimated1RM(100, 1)).toBe(100);
    expect(estimated1RM(100, 10)).toBe(133.33);
    expect(estimated1RM(100, 15)).toBeNull();
    expect(estimated1RM(0, 5)).toBeNull();
  });

  it("variação percentual sem base retorna null", () => {
    expect(percentChange(110, 100)).toBe(10);
    expect(percentChange(5, 0)).toBeNull();
  });

  it("semana começa na segunda-feira", () => {
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // domingo
    expect(weekStart("2026-12-14")).toBe("2026-12-14"); // segunda
  });

  it("agrupa por semana preenchendo semanas vazias", () => {
    const r = bucketize(["2026-11-30", "2026-12-02", "2026-12-14"], (d) => d, () => 1, "week", "2026-11-30", "2026-12-14");
    expect(r).toEqual([{ key: "2026-11-30", value: 2 }, { key: "2026-12-07", value: 0 }, { key: "2026-12-14", value: 1 }]);
  });

  it("agrupa por mês", () => {
    const r = bucketize([{ d: "2026-10-05", v: 100 }, { d: "2026-12-01", v: 50 }], (x) => x.d, (x) => x.v, "month", "2026-10-01", "2026-12-14");
    expect(r.map((x) => x.value)).toEqual([100, 0, 50]);
  });

  it("sequência semanal ignora a semana atual ainda sem treino", () => {
    const dates = ["2026-11-24", "2026-12-02", "2026-12-09"];
    expect(weeklyStreak(dates, "2026-12-14")).toBe(3);
    expect(weeklyStreak([...dates, "2026-12-14"], "2026-12-14")).toBe(4);
    expect(weeklyStreak(["2026-11-10"], "2026-12-14")).toBe(0);
  });

  it("consistência = % de semanas com treino", () => {
    expect(consistency(["2026-11-30", "2026-12-14"], "2026-11-30", "2026-12-14")).toBe(67);
  });
});
