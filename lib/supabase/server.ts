import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { assertSupabaseEnv, publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/** Cliente Supabase com a sessão do usuário (RLS aplicada). */
export async function createClient() {
  assertSupabaseEnv();
  const cookieStore = await cookies();
  // O supabase-js lê o relógio (expiração do token). Dados por usuário são sempre
  // de tempo de requisição: io() mantém isso fora de qualquer prerender.
  await io();
  return createServerClient<Database>(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chamado a partir de um Server Component: o proxy renova a sessão.
        }
      },
    },
  });
}

export type ServerSupabase = Awaited<ReturnType<typeof createClient>>;
