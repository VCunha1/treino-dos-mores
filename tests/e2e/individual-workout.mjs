/**
 * E2E (Playwright): cadastro → onboarding → planejamento → treino individual →
 * recarregar no meio (recuperação) → finalizar → histórico.
 * Requer o app rodando (BASE_URL) e Supabase local. Uso:
 *   BASE_URL=http://localhost:3000 node tests/e2e/individual-workout.mjs
 */
import { createRequire } from "node:module";
// Playwright pré-instalado no ambiente (ou instale com `npm i -D playwright`)
const { chromium } = createRequire(import.meta.url)("playwright");
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.E2E_SCREENSHOTS ?? "";
const email = `teste+e2e-${Date.now()}@example.test`;
const password = "SenhaForte123!";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("[pageerror]", e.message));
const shot = async (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

try {
  // Cadastro
  await page.goto(`${BASE}/cadastro`);
  await page.fill("#name", "[TESTE] Ana E2E");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.fill("#confirm", password);
  await shot("01-cadastro");
  await page.click("button[type=submit]");
  await page.waitForURL("**/boas-vindas", { timeout: 15000 });
  console.log("✓ cadastro e login automático");

  // Onboarding
  await page.getByRole("button", { name: "Hipertrofia" }).click();
  await page.getByRole("button", { name: "Seg" }).click();
  await page.fill("#weight", "62,5");
  await shot("02-onboarding");
  await page.getByRole("button", { name: "Concluir perfil" }).click();
  await page.waitForURL("**/casal**", { timeout: 15000 });
  console.log("✓ onboarding concluído");

  // Planejamento
  await page.goto(`${BASE}/planejamento`);
  await page.getByRole("button", { name: "Novo" }).click();
  await page.fill("#plan-title", "[TESTE] Plano E2E");
  await page.selectOption("#plan-split", "FULL_BODY");
  await page.getByRole("button", { name: "Criar e editar" }).click();
  await page.waitForURL(/\/planejamento\/[0-9a-f-]{36}$/, { timeout: 15000 });
  await page.getByRole("button", { name: "Adicionar exercício" }).first().click();
  await page.getByPlaceholder("Buscar exercício ou equipamento").fill("agachamento livre");
  await page.getByRole("button", { name: /Agachamento livre/ }).click();
  await page.getByText("Agachamento livre").first().waitFor();
  // define carga inicial
  await page.getByRole("button", { name: /Agachamento livre/ }).click();
  const load = page.locator("label:has-text('Carga inicial') input");
  await load.fill("40");
  await load.blur();
  await page.waitForTimeout(600);
  await shot("03-editor");
  console.log("✓ planejamento criado e editado");

  // Iniciar treino
  await page.getByRole("button", { name: "Iniciar" }).click();
  await page.waitForURL(/\/treino\/[0-9a-f-]{36}$/, { timeout: 15000 });
  await page.getByRole("heading", { name: /Agachamento livre/i }).waitFor();
  const sessionUrl = page.url();

  // Série 1: carga sugerida 40 já vem preenchida; informa reps e conclui
  await page.getByLabel("Repetições da série 1").fill("10");
  await page.getByLabel("Concluir série 1").click();
  await page.getByText("Descansando").first().waitFor({ timeout: 5000 });
  await page.getByText("Salvo", { exact: true }).waitFor({ timeout: 10000 });
  await shot("04-treino");
  console.log("✓ série registrada e descanso iniciado");

  // Recarregar a página no meio do treino (recuperação)
  await page.reload();
  await page.getByLabel("Desmarcar série 1").waitFor({ timeout: 10000 });
  assert.equal(await page.getByLabel("Repetições da série 1").inputValue(), "10");
  console.log("✓ treino recuperado após recarregar");

  // /treino mostra opção de continuar
  await page.goto(`${BASE}/treino`);
  await page.getByText("Treino em andamento").waitFor();
  await page.getByRole("link", { name: "Continuar treino" }).click();
  await page.waitForURL(sessionUrl);
  console.log("✓ oferta de continuar sessão interrompida");

  // Série 2 offline → volta online e sincroniza
  await page.context().setOffline(true);
  await page.getByLabel("Carga da série 2 em kg").fill("45");
  await page.getByLabel("Repetições da série 2").fill("8");
  await page.getByLabel("Concluir série 2").click();
  await page.getByText(/pendente/).waitFor({ timeout: 5000 });
  await page.context().setOffline(false);
  await page.getByText("Salvo", { exact: true }).waitFor({ timeout: 20000 });
  console.log("✓ série registrada offline e sincronizada ao reconectar");

  // Finalizar
  await page.getByRole("button", { name: "Finalizar treino" }).click();
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await page.waitForURL(/\/historico\/.*finalizado=1/, { timeout: 15000 });
  await page.getByText("Treino concluído!").waitFor();
  const body = await page.textContent("main");
  assert.match(body, /760 kg/); // 10×40 + 8×45
  await shot("05-resumo");
  console.log("✓ treino finalizado com volume correto no resumo");

  await page.goto(`${BASE}/historico`);
  await page.getByText("[TESTE] Plano E2E").first().waitFor();
  console.log("✓ treino aparece no histórico");
  console.log("\nE2E individual: OK");
} catch (e) {
  await shot("erro");
  console.error("E2E FALHOU:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
