/**
 * E2E de Refeições com duas contas vinculadas (dados de teste "[TESTE]"):
 *  - registro com foto pela interface (a foto é reduzida para JPEG no navegador);
 *  - sem chave de IA, a refeição é salva e a tela diz que a análise está indisponível;
 *  - a análise exibida vem de um DADO DE TESTE gravado com a service role, como o servidor grava;
 *  - o par só vê as refeições compartilhadas; esconder tira o acesso; apagar remove a foto.
 * Uso: BASE_URL=http://localhost:3000 node tests/e2e/meals.mjs  (com .env.test.local carregado)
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
  const email = `teste+meals-${tag}-${stamp}@example.test`;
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

const browser = await chromium.launch();
const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } });
const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } });
const pa = await ctxA.newPage();
const pb = await ctxB.newPage();
for (const p of [pa, pb]) p.on("pageerror", (e) => console.error("[pageerror]", e.message));
const shot = async (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/meals-${n}.png`, fullPage: true });

// Imagem de teste gerada aqui (um "prato" desenhado), grande para exercitar a redução
async function testPhoto() {
  const p = await browser.newPage({ viewport: { width: 2400, height: 1800 } });
  await p.setContent(`<body style="margin:0;background:#6b4f3a;display:grid;place-items:center;height:100vh">
    <div style="width:1300px;height:1300px;border-radius:50%;background:#f4f1ea;display:grid;place-items:center">
      <div style="width:900px;height:900px;border-radius:50%;background:radial-gradient(circle at 35% 40%,#f2e6c9 0 22%,transparent 23%),radial-gradient(circle at 65% 45%,#4a2b1a 0 20%,transparent 21%),radial-gradient(circle at 50% 70%,#c98a3d 0 18%,transparent 19%),#2f7d32"></div>
    </div></body>`);
  const buf = await p.screenshot({ type: "png" });
  await p.close();
  return buf;
}

async function login(page, email) {
  await page.goto(`${BASE}/entrar`);
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL("**/inicio", { timeout: 15000 });
}

async function register(page, photo, { type, note, shareOff }) {
  await page.getByRole("button", { name: "Registrar refeição" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Foto da refeição").setInputFiles({ name: "prato.png", mimeType: "image/png", buffer: photo });
  await dialog.getByAltText("Prévia da refeição").waitFor();
  await dialog.getByRole("button", { name: type, exact: true }).click();
  if (note) await dialog.getByLabel("Observação (opcional)").fill(note);
  if (shareOff) await dialog.getByRole("switch").click();
  await dialog.getByRole("button", { name: /Salvar/ }).click();
  await page.getByText(/Refeição salva, mas sem análise|Refeição registrada/).waitFor({ timeout: 30000 });
  await dialog.waitFor({ state: "hidden" });
}

try {
  const photo = await testPhoto();
  await login(pa, ana.email);
  await login(pb, beto.email);

  // 1) Página vazia, com navegação
  await pa.goto(`${BASE}/mais`);
  await pa.getByRole("link", { name: /Refeições/ }).click();
  await pa.waitForURL("**/refeicoes");
  await pa.getByText("Nenhuma refeição ainda").waitFor();
  await pa.getByText("Análise por IA indisponível.").first().waitFor();
  console.log("✓ página vazia e aviso honesto de IA não configurada");

  // 2) Registro compartilhado e privado
  await register(pa, photo, { type: "Almoço", note: "[TESTE] arroz, feijão e frango" });
  await register(pa, photo, { type: "Jantar", shareOff: true });
  const { data: rows } = await ana.client.from("meals").select("id, meal_type, visibility, photo_path, note, ai_status").order("created_at");
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => [r.meal_type, r.visibility]), [["almoco", "couple"], ["jantar", "private"]]);
  assert.ok(rows.every((r) => r.photo_path.startsWith(`${ana.id}/`) && r.photo_path.endsWith(".jpg")));
  const { data: blob } = await ana.client.storage.from("meal-photos").download(rows[0].photo_path);
  assert.equal(blob.type, "image/jpeg");
  assert.ok(blob.size < photo.length, `foto não foi reduzida: ${blob.size} >= ${photo.length}`);
  await pa.getByRole("article", { name: "Almoço de Ana" }).waitFor();
  await pa.getByRole("article", { name: "Jantar de Ana" }).getByText("Só você").waitFor();
  console.log("✓ registro com foto reduzida (JPEG), tipo, observação e visibilidade");

  // 3) Análise (dado de teste gravado como o servidor grava) aparece no card e avisa o par
  const fixture = {
    ai_status: "done", ai_is_food: true, ai_description: "[TESTE] Arroz, feijão, frango e salada",
    ai_items: [{ name: "Arroz", portion: "4 colheres", calories_kcal: 160 }, { name: "Feijão", portion: "1 concha", calories_kcal: 110 }],
    calories_kcal: 620, calories_min: 520, calories_max: 740, protein_g: 42, carbs_g: 70, fat_g: 16,
    ai_comment: "[TESTE] Comentário de teste (fixture, não gerado por IA).", ai_model: "teste", analyzed_at: new Date().toISOString(),
  };
  await admin.from("meals").update(fixture).eq("id", rows[0].id);
  await pa.reload();
  const card = pa.getByRole("article", { name: "Almoço de Ana" });
  await card.getByText("620").waitFor();
  await card.getByText("entre 520 e 740 kcal").waitFor();
  await card.getByText(/Comentário de teste/).waitFor();
  await pa.getByRole("region", { name: "Resumo de hoje" }).getByText("620").first().waitFor();
  await shot(pa, "ana");
  console.log("✓ calorias, faixa, macros, comentário e total do dia");

  // 4) O par vê só a compartilhada, com a foto carregada
  await pb.goto(`${BASE}/refeicoes`);
  const seen = pb.getByRole("article", { name: "Almoço de Ana" });
  await seen.waitFor();
  assert.equal(await pb.getByRole("article", { name: "Jantar de Ana" }).count(), 0);
  await seen.locator("img").first().evaluate((img) => img.complete || new Promise((r) => (img.onload = r)));
  assert.ok(await seen.locator("img").last().evaluate((img) => img.naturalWidth > 0), "foto não carregou para o par");
  assert.equal(await seen.getByRole("button", { name: "Opções da refeição" }).count(), 0);
  assert.equal(await seen.getByRole("button", { name: "Apagar" }).count(), 0);
  await pb.getByRole("link", { name: "De Ana" }).click();
  await pb.waitForURL("**/refeicoes?quem=par");
  await seen.waitFor();
  const { data: notes } = await beto.client.from("notifications").select("type, title").eq("type", "partner_meal");
  assert.equal(notes.length, 1);
  assert.match(notes[0].title, /registrou o almoço/);
  await shot(pb, "beto");
  console.log("✓ par vê só a compartilhada (com foto), sem ações de dono, e recebe aviso");

  // 5) Esconder tira o acesso
  await card.getByRole("button", { name: "Opções da refeição" }).click();
  await pa.getByRole("menuitem", { name: /Esconder de Beto/ }).click();
  await card.getByText("Só você").waitFor();
  await pb.goto(`${BASE}/refeicoes`);
  await pb.getByText("Nenhuma refeição ainda").waitFor();
  const { error: dlErr } = await beto.client.storage.from("meal-photos").download(rows[0].photo_path);
  assert.ok(dlErr, "par ainda acessa a foto escondida");
  console.log("✓ esconder remove o acesso do par à refeição e à foto");

  // 6) Apagar com confirmação remove registro e foto
  await card.getByRole("button", { name: "Apagar" }).click();
  await pa.getByRole("alertdialog").getByRole("button", { name: "Apagar" }).click();
  await pa.getByText("Refeição apagada.").waitFor();
  const { count } = await ana.client.from("meals").select("id", { count: "exact", head: true }).eq("id", rows[0].id);
  assert.equal(count, 0);
  const { data: left } = await admin.storage.from("meal-photos").list(ana.id);
  assert.ok(!left.some((f) => rows[0].photo_path.endsWith(f.name)), "foto não foi apagada");
  console.log("✓ apagar remove registro e foto");

  const overflow = await pa.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 0, `overflow horizontal: ${overflow}px`);
  console.log("\nE2E meals: OK");
} catch (e) {
  await shot(pa, "erro-a");
  await shot(pb, "erro-b");
  console.error("E2E FALHOU:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  for (const u of [ana, beto]) {
    const { data: files } = await admin.storage.from("meal-photos").list(u.id);
    if (files?.length) await admin.storage.from("meal-photos").remove(files.map((f) => `${u.id}/${f.name}`));
    await admin.auth.admin.deleteUser(u.id);
  }
}
