/**
 * Helpers de testes de integração. Executam contra um Supabase REAL (local via
 * `supabase start` ou um projeto de testes). A service role é usada SOMENTE aqui,
 * para criar usuários de teste; todas as verificações usam clientes autenticados
 * como usuários comuns, exatamente como o navegador.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

export const SUPABASE_URL = process.env.TEST_SUPABASE_URL ?? "";
export const ANON_KEY = process.env.TEST_SUPABASE_ANON_KEY ?? "";
const SERVICE_KEY = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY ?? "";

export const integrationEnabled = Boolean(SUPABASE_URL && ANON_KEY && SERVICE_KEY);

export function admin(): SupabaseClient {
  return createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function anonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type TestUser = { id: string; email: string; client: SupabaseClient };

export async function createTestUser(name: string): Promise<TestUser> {
  const email = `teste+${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const password = `Senha-${randomUUID()}`;
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: `[TESTE] ${name}` },
  });
  if (error || !data.user) throw error ?? new Error("Falha ao criar usuário de teste");
  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client };
}

export async function deleteTestUsers(users: TestUser[]) {
  const a = admin();
  for (const u of users) await a.auth.admin.deleteUser(u.id);
}

/** Cria um casal: `adminUser` convida e `partner` aceita. */
export async function linkCouple(adminUser: TestUser, partner: TestUser) {
  const { data: inv, error } = await adminUser.client.rpc("create_couple_invitation", { p_valid_hours: 24 });
  if (error) throw error;
  const { error: acceptError } = await partner.client.rpc("accept_couple_invitation", { p_code: inv.code });
  if (acceptError) throw acceptError;
  return inv as { id: string; code: string; couple_id: string };
}

export async function firstSystemExercise(client: SupabaseClient, name = "Supino reto com barra") {
  const { data, error } = await client.from("exercises").select("id").is("owner_id", null).eq("name", name).single();
  if (error) throw error;
  return data.id as string;
}

/** Cria um plano com um dia e um exercício para o dono `ownerId`, usando o cliente de quem cria. */
export async function createPlan(client: SupabaseClient, ownerId: string, opts?: { load?: number; title?: string }) {
  const { data: plan, error } = await client
    .from("workout_plans")
    .insert({ owner_id: ownerId, title: opts?.title ?? "[TESTE] Plano", split_type: "ABC" })
    .select()
    .single();
  if (error) throw error;
  const { data: day, error: dayError } = await client
    .from("workout_plan_days")
    .insert({ plan_id: plan.id, name: "Treino A", weekdays: [1, 3, 5] })
    .select()
    .single();
  if (dayError) throw dayError;
  const exerciseId = await firstSystemExercise(client);
  const { data: pe, error: peError } = await client
    .from("workout_plan_exercises")
    .insert({ plan_day_id: day.id, exercise_id: exerciseId, sets: 3, reps_min: 8, reps_max: 12, initial_load_kg: opts?.load ?? 40 })
    .select()
    .single();
  if (peError) throw peError;
  return { plan, day, planExercise: pe, exerciseId };
}
