/**
 * E2E do Cycle Sync com duas contas vinculadas (dados de teste "[TESTE]"):
 *  - módulo desativado por padrão; ativar não compartilha nada;
 *  - registro de menstruação e de sintomas pela interface;
 *  - o par só vê categorias autorizadas, nunca observações; revogar some na hora;
 *  - auditoria de consentimento; exclusão de todos os registros com confirmação.
 * Uso: BASE_URL=http://localhost:3000 node tests/e2e/cycle.mjs  (com .env.test.local carregado)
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
const password = "SenhaForte123!";
const stamp = Date.now();

async function makeUser(tag, name) {
  const email = `teste+cycle-${tag}-${stamp}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: name } });
  if (error) throw error;
  const client = createClient(URL_, ANON, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password });
  await client.from("profiles").update({ onboarding_completed: true }).eq("id", data.user.id);
  return { id: data.user.id, email, client };
}

const ana = await makeUser("ana", "[TESTE] Ana");
const beto = await makeUser("beto", "[TESTE] Beto");
const { data: inv, error: invErr } = await beto.client.rpc("create_couple_invitation", { p_valid_hours: 24 });
if (invErr) throw invErr;
const { error: accErr } = await ana.client.rpc("accept_couple_invitation", { p_code: inv.code });
if (accErr) throw accErr;

// Histórico anterior (para ter estimativa): inserido pela própria Ana, via RLS.
const iso = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return iso(d); };
for (const n of [86, 58]) {
  const { error } = await ana.client.from("menstrual_cycles").insert({ period_start: daysAgo(n), period_end: daysAgo(n - 4), perceived_regularity: "regular", notes: "[TESTE] nota antiga" });
  if (error) throw error;
}

const browser = await chromium.launch();
const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
const pa = await ctxA.newPage();
const pb = await ctxB.newPage();
for (const p of [pa, pb]) p.on("pageerror", (e) => console.error("[pageerror]", e.message));
const shot = async (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/cycle-${n}.png`, fullPage: true });

async function login(page, email) {
  await page.goto(`${BASE}/entrar`);
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL("**/inicio", { timeout: 15000 });
}
const partnerCard = (page) => page.getByRole("region", { name: "Cycle Sync de Ana" });

try {
  await login(pa, ana.email);
  await login(pb, beto.email);

  // 1) Desativado por padrão
  await pa.goto(`${BASE}/ciclo`);
  await pa.getByRole("button", { name: "Ativar Cycle Sync", exact: true }).waitFor();
  await shot(pa, "01-intro");
  await pa.getByRole("button", { name: "Ativar Cycle Sync", exact: true }).click();
  await pa.getByLabel("Resumo do ciclo").waitFor({ timeout: 10000 });
  const { data: view0 } = await beto.client.rpc("get_partner_cycle_view");
  assert.deepEqual(view0.shared, [], "ativar não compartilha nada");
  console.log("✓ módulo desativado por padrão; ativar não compartilha nada");

  // 2) Registrar menstruação atual pela interface
  await pa.getByRole("button", { name: "Registrar menstruação" }).click();
  await pa.fill("#period-start", daysAgo(30));
  await pa.fill("#period-end", daysAgo(26));
  await pa.fill("#period-notes", "[TESTE] observação privada do período");
  await pa.getByRole("button", { name: "Registrar", exact: true }).click();
  await pa.getByText("Menstruação registrada.").waitFor({ timeout: 10000 });
  await pa.getByLabel("Resumo do ciclo").getByText(/± \d+ dias/).waitFor({ timeout: 10000 });
  console.log("✓ 3 registros regulares geram estimativa com margem");

  // 3) Registro de sintomas
  await pa.getByRole("radiogroup", { name: "Cólica" }).getByRole("radio", { name: "Moderada" }).click();
  await pa.getByRole("radiogroup", { name: "Disposição" }).getByRole("radio", { name: "Baixa", exact: true }).click();
  await pa.fill("#log-notes", "[TESTE] nota privada do dia");
  await pa.getByRole("button", { name: "Salvar registro" }).click();
  await pa.getByText("Registro salvo.").waitFor({ timeout: 10000 });
  await pa.getByText(/Cólica \(moderada\) · disposição baixa/).waitFor();
  await shot(pa, "02-registro");
  console.log("✓ sintomas e disposição registrados");

  // 4) Calendário
  await pa.getByRole("link", { name: "Calendário" }).click();
  await pa.getByText("Menstruações registradas").waitFor();
  assert.ok((await pa.locator("td span[title*='menstruação registrada']").count()) + (await pa.locator("td span[title*='estimativa']").count()) > 0, "calendário marca dias");
  await shot(pa, "03-calendario");
  console.log("✓ calendário com registros e estimativa");

  // 5) Par não vê nada no dashboard
  await pb.goto(`${BASE}/inicio`);
  await pb.locator("main").getByRole("navigation", { name: "Atalhos" }).waitFor();
  assert.equal(await partnerCard(pb).count(), 0, "sem permissão, nada aparece para o par");

  // 6) Conceder sintomas + disposição
  await pa.getByRole("link", { name: "Privacidade" }).click();
  await pa.getByRole("switch", { name: "Sintomas recentes" }).click();
  await pa.getByText("Permissão concedida.").first().waitFor({ timeout: 10000 });
  await pa.getByRole("switch", { name: "Resumo de disposição" }).click();
  await pa.waitForFunction(() => document.querySelectorAll("[data-sonner-toast]").length >= 2, null, { timeout: 10000 }).catch(() => {});
  await pa.waitForTimeout(800);

  await pb.reload();
  await partnerCard(pb).waitFor({ timeout: 10000 });
  const cardText = await partnerCard(pb).textContent();
  assert.match(cardText, /Cólica · moderada/);
  assert.match(cardText, /Disposição\s*Baixa/);
  assert.doesNotMatch(cardText, /\[TESTE\] nota|observação privada/, "observações nunca aparecem");
  assert.doesNotMatch(cardText, /Próxima menstruação|Fase estimada/, "categorias não autorizadas ficam ocultas");
  await shot(pb, "04-par-ve");
  console.log("✓ par vê só as categorias autorizadas e nunca observações");

  // 7) Revogar tudo
  await pa.getByRole("button", { name: "Revogar tudo agora" }).click();
  await pa.getByText("Todos os compartilhamentos foram revogados.").waitFor({ timeout: 10000 });
  await pb.reload();
  await pb.locator("main").getByRole("navigation", { name: "Atalhos" }).waitFor();
  assert.equal(await partnerCard(pb).count(), 0, "revogação imediata");
  console.log("✓ revogação imediata");

  // 8) Auditoria
  await pa.reload();
  const audit = pa.getByRole("list", { name: "Histórico de consentimento" });
  await audit.waitFor();
  const auditText = await audit.textContent();
  assert.match(auditText, /Compartilhar: sintomas recentes/);
  assert.match(auditText, /Revogado/);
  assert.match(auditText, /Concedido/);
  await shot(pa, "05-privacidade");
  console.log("✓ histórico de consentimento");

  // 9) Excluir tudo com confirmação
  await pa.getByRole("button", { name: "Excluir todos os registros" }).click();
  await pa.getByRole("alertdialog").getByRole("button", { name: "Excluir tudo" }).click();
  await pa.getByText("Todos os registros do ciclo foram excluídos.").waitFor({ timeout: 10000 });
  const [{ count: c1 }, { count: c2 }] = await Promise.all([
    ana.client.from("menstrual_cycles").select("id", { count: "exact", head: true }),
    ana.client.from("cycle_symptom_logs").select("id", { count: "exact", head: true }),
  ]);
  assert.equal(c1, 0);
  assert.equal(c2, 0);
  console.log("✓ exclusão de todos os registros");

  // Sem overflow horizontal
  for (const aba of ["registro", "calendario", "privacidade"]) {
    await pa.goto(`${BASE}/ciclo?aba=${aba}`);
    const overflow = await pa.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 0, `overflow horizontal em ${aba}: ${overflow}px`);
  }
  console.log("\nE2E cycle: OK");
} catch (e) {
  await shot(pa, "erro-a");
  await shot(pb, "erro-b");
  console.error("E2E FALHOU:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  await admin.auth.admin.deleteUser(ana.id);
  await admin.auth.admin.deleteUser(beto.id);
}
