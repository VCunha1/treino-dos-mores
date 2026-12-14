"use client";
import { useCallback, useRef, useSyncExternalStore } from "react";

/**
 * Relógio que re-renderiza a cada `intervalMs` (para contagens regressivas).
 * Retorna `null` no servidor e durante a hidratação: o horário do servidor nunca
 * coincide com o do navegador, e renderizá-lo causaria divergência de hidratação.
 */
export function useNow(intervalMs = 250, enabled = true): number | null {
  const latest = useRef<number | null>(null);
  const subscribe = useCallback(
    (notify: () => void) => {
      const tick = () => {
        latest.current = Date.now();
        notify();
      };
      tick();
      if (!enabled) return () => {};
      const id = setInterval(tick, intervalMs);
      return () => clearInterval(id);
    },
    [intervalMs, enabled],
  );
  // Valor capturado no último tick: estável entre leituras do mesmo render.
  const getSnapshot = useCallback(() => latest.current, []);
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

const getServerSnapshot = () => null;
