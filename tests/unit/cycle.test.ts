import { describe, expect, it } from "vitest";
import { addDays, cycleMonthMarks, diffDays, parseSymptoms } from "@/lib/cycle/cycle";

describe("cycle helpers", () => {
  it("addDays/diffDays cruzam meses e anos", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(diffDays("2027-01-02", "2026-12-30")).toBe(3);
  });

  it("parseSymptoms descarta chaves e intensidades inválidas", () => {
    expect(parseSymptoms({ cramps: 2, headache: 4, foo: 1, fatigue: "1" })).toEqual({ cramps: 2 });
    expect(parseSymptoms(null)).toEqual({});
    expect(parseSymptoms([1])).toEqual({});
  });

  it("marca menstruação, registros e janela estimada no mês", () => {
    const marks = cycleMonthMarks({
      month: "2026-12",
      today: "2026-12-14",
      cycles: [
        { period_start: "2026-11-30", period_end: "2026-12-03" },
        { period_start: "2026-11-02", period_end: "2026-11-06" },
      ],
      logDates: ["2026-12-01", "2026-11-20"],
      overview: { prediction_reliable: true, predicted_next_start: "2026-12-28", prediction_window_days: 2, average_period_length: 5 },
    });
    expect(Object.keys(marks).filter((d) => marks[d].period)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(marks["2026-12-01"].log).toBe(true);
    expect(marks["2026-11-20"]).toBeUndefined();
    expect(Object.keys(marks).filter((d) => marks[d].predicted)).toEqual(["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30"]);
  });

  it("sem previsão confiável não marca estimativa; período aberto não passa de hoje", () => {
    const marks = cycleMonthMarks({
      month: "2026-12",
      today: "2026-12-12",
      cycles: [{ period_start: "2026-12-10", period_end: null }],
      logDates: [],
      overview: { prediction_reliable: false, predicted_next_start: null, prediction_window_days: null, average_period_length: 6 },
    });
    expect(Object.keys(marks)).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(Object.values(marks).some((m) => m.predicted)).toBe(false);
  });
});
