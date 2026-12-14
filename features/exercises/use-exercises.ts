"use client";
import { useCallback, useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import type { Exercise } from "./types";

/** Biblioteca visível ao usuário (sistema + próprios + do par), via RLS. */
export function useExercises() {
  const [exercises, setExercises] = useState<Exercise[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await getBrowserClient().from("exercises").select("*").order("name");
    if (err) setError("Não foi possível carregar os exercícios.");
    else setExercises(data);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carregamento inicial
    void load();
  }, [load]);

  return { exercises, error, reload: load };
}
