/**
 * E2E do AI Coach SEM chave de IA:
 *  1. a página mostra claramente que a integração não está configurada (nada simulado);
 *  2. o fluxo de decisão de uma sugestão (ver o que muda, editar, aplicar, recusar)
 *     funciona e só altera o plano após confirmação.
 * A sugestão é um DADO DE TESTE marcado "[TESTE]", gravado com a service role da
 * mesma forma que o servidor grava as sugestões reais.
 * Uso: BASE_URL=http://localhost:3000 node tests/e2e/coach.mjs  (com .env.test.local carregado)
 */
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { createClient } = require("@supabase/supabase-js");

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.E2E_SCREENSHOTS ?? "";
const URL_ = process.env.TEST_SUPABASE_URL;
const ANON = process.env.TEST_SUPABASE_ANON_KEY;
const SERVICE = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !ANON || !SERVICE) throw new Error("Carregue .env.test.local (TEST_SUPABASE_*).");

const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
const email = `teste+coach-${Date.now()}@example.test`;
const password = "SenhaForte123!";
const { data: created, error: cErr } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: "[TESTE] Coach E2E" } });
if (cErr) throw cErr;
const uid = created.user.id;
const user = createClient(URL_, ANON, { auth: { persistSession: false } });
await user.auth.signInWithPassword({ email, password });
await user.from("profiles").update({ onboarding_completed: true }).eq("id", uid);

// Plano real do usuário
const { data: plan } = await user.from("workout_plans").insert({ owner_id: uid, title: "[TESTE] Plano Coach", split_type: "FULL_BODY" }).select().single();
const { data: day } = await user.from("workout_plan_days").insert({ plan_id: plan.id, name: "Treino A" }).select().single();
const { data: ex } = await user.from("exercises").select("id").is("owner_id", null).eq("name", "Agachamento livre").single();
const { data: pe } = await user.from("workout_plan_exercises").insert({ plan_day_id: day.id, exercise_id: ex.id, position: 0, sets: 3, reps_min: 8, reps_max: 12, rest_seconds: 90 }).select().single();

// Conversa + fixture de sugestão (claramente marcada como teste)
const { data: conv } = await user.from("ai_conversations").insert({ title: "[TESTE] Conversa de teste" }).select().single();
await user.from("ai_messages").insert({ conversation_id: conv.id, role: "user", content: "[TESTE] Pode ajustar meu agachamento?" });
const { data: msg } = await admin.from("ai_messages").insert({ user_id: uid, conversation_id: conv.id, role: "assistant", content: "[TESTE] Mensagem de teste (fixture, não gerada por IA).", context_used: ["planos"] }).select().single();
const mk = (title, fields) => admin.from("ai_suggestions").insert({
  user_id: uid, conversation_id: conv.id, message_id: msg.id, plan_id: plan.id, title,
  changes: { operations: [{ op: "update_exercise", plan_exercise_id: pe.id, fields }] },
}).select().single();
const { data: s1 } = await mk("[TESTE] Mais volume no agachamento", { sets: 4, rest_seconds: 120 });
const { data: s2 } = await mk("[TESTE] Outra proposta", { sets: 6 });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("[pageerror]", e.message));
const shot = async (n) => SHOTS && page.screenshot({ path: `${SHOTS}/coach-${n}.png`, fullPage: true });
try {
  await page.goto(`${BASE}/entrar`);
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL("**/inicio", { timeout: 15000 });

  await page.goto(`${BASE}/coach`);
  await page.getByText("AI Coach não configurado.").waitFor();
  assert.equal(await page.getByLabel("Mensagem para o AI Coach").count(), 0, "sem chave não há campo de envio");
  await shot("01-nao-configurado");
  console.log("✓ sem chave: aviso claro e nenhum envio possível");

  await page.goto(`${BASE}/coach?c=${conv.id}`);
  const card = page.locator("div", { has: page.getByText("[TESTE] Mais volume no agachamento") }).filter({ has: page.getByRole("button", { name: "Editar" }) }).last();
  await card.getByText("Séries").waitFor();
  assert.equal(await page.getByLabel("Mensagem para o AI Coach").count(), 0, "conversa antiga sem chave: sem campo de envio");
  assert.match(await card.textContent(), /3\s*4/); // de 3 para 4
  await shot("02-sugestao");

  // Nada mudou ainda
  let { data: before } = await user.from("workout_plan_exercises").select("sets, rest_seconds").eq("id", pe.id).single();
  assert.deepEqual(before, { sets: 3, rest_seconds: 90 });
  console.log("✓ sugestão mostra o que muda e não altera o plano sozinha");

  // Editar: 4 → 5 séries, depois aplicar
  await card.getByRole("button", { name: "Editar" }).click();
  await card.getByLabel(/Séries em Ajustar Agachamento livre/).fill("5");
  await card.getByRole("button", { name: "Aplicar edição" }).click();
  await page.getByText("Alterações aplicadas ao planejamento.").waitFor({ timeout: 10000 });
  const { data: after } = await user.from("workout_plan_exercises").select("sets, rest_seconds").eq("id", pe.id).single();
  assert.deepEqual(after, { sets: 5, rest_seconds: 120 });
  console.log("✓ editar e aplicar altera o plano exatamente como confirmado");

  // Recusar a segunda
  const card2 = page.locator("div", { has: page.getByText("[TESTE] Outra proposta") }).filter({ has: page.getByRole("button", { name: "Recusar" }) }).last();
  await card2.getByRole("button", { name: "Recusar" }).click();
  await page.getByText("Sugestão recusada.").waitFor({ timeout: 10000 });
  const { data: st } = await user.from("ai_suggestions").select("id, status").in("id", [s1.id, s2.id]).order("created_at");
  assert.deepEqual(st.map((r) => r.status), ["applied", "rejected"]);
  const { data: still } = await user.from("workout_plan_exercises").select("sets").eq("id", pe.id).single();
  assert.equal(still.sets, 5);
  await shot("03-decididas");
  console.log("✓ recusar não altera o plano");
  console.log("\nE2E coach: OK");
} catch (e) {
  await shot("erro");
  console.error("E2E FALHOU:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  await admin.auth.admin.deleteUser(uid);
}
