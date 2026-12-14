import { describe, expect, it } from "vitest";
import { adjustTimer, idleTimer, pauseTimer, remainingSeconds, resetTimer, resumeTimer, startTimer, timerStatus } from "@/lib/workout/timer";

const T0 = Date.UTC(2026, 0, 1, 10, 0, 0);

describe("temporizador de descanso", () => {
  it("inicia, conta, pausa, retoma e termina", () => {
    let t = startTimer(idleTimer(90), T0);
    expect(timerStatus(t, T0)).toBe("running");
    expect(remainingSeconds(t, T0 + 30_000)).toBe(60);
    t = pauseTimer(t, T0 + 30_000);
    expect(timerStatus(t, T0 + 999_999)).toBe("paused");
    expect(remainingSeconds(t, T0 + 999_999)).toBe(60);
    t = resumeTimer(t, T0 + 100_000);
    expect(remainingSeconds(t, T0 + 100_000)).toBe(60);
    expect(timerStatus(t, T0 + 160_000)).toBe("done");
    expect(remainingSeconds(t, T0 + 200_000)).toBe(0);
  });

  it("reinicia para a duração configurada", () => {
    const t = resetTimer(startTimer(idleTimer(60), T0));
    expect(timerStatus(t)).toBe("idle");
    expect(remainingSeconds(t)).toBe(60);
  });

  it("ajusta duração parado, rodando e pausado", () => {
    expect(adjustTimer(idleTimer(60), 15).durationSeconds).toBe(75);
    const running = adjustTimer(startTimer(idleTimer(60), T0), 30, T0 + 10_000);
    expect(remainingSeconds(running, T0 + 10_000)).toBe(80);
    const paused = adjustTimer(pauseTimer(startTimer(idleTimer(60), T0), T0 + 10_000), -15, T0 + 20_000);
    expect(remainingSeconds(paused)).toBe(35);
  });

  it("limita a duração entre 5s e 1h", () => {
    expect(adjustTimer(idleTimer(10), -100).durationSeconds).toBe(5);
    expect(startTimer(idleTimer(60), T0, 99_999).durationSeconds).toBe(3600);
  });

  it("é baseado em horário absoluto (sobrevive a recarregar a página)", () => {
    const t = startTimer(idleTimer(90), T0);
    const restored = JSON.parse(JSON.stringify(t));
    expect(remainingSeconds(restored, T0 + 45_000)).toBe(45);
  });
});
