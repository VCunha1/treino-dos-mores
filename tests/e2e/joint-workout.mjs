/**
 * E2E (Playwright) do modo TREINAR JUNTOS com dois navegadores independentes:
 * cadastro de duas contas → vínculo por código → sessão conjunta → cada pessoa
 * registra as PRÓPRIAS cargas → progresso do par em tempo real → finalização
 * → resumo conjunto com volumes separados.
 * Requer o app rodando (BASE_URL) e Supabase local. Uso:
 *   BASE_URL=http://localhost:3000 node tests/e2e/joint-workout.mjs
 */
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.E2E_SCREENSHOTS ?? "";
const stamp = Date.now();
const password = "SenhaForte123!";

const browser = await chromium.launch();
async function newUser(label) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error(`[pageerror ${label}]`, e.message));
  return page;
}
const ana = await newUser("ana");
const beto = await newUser("beto");
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/juntos-${name}.png`, fullPage: true });

async function signup(page, name, email) {
  await page.goto(`${BASE}/cadastro`);
  await page.fill("#name", name);
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.fill("#confirm", password);
  await page.click("button[type=submit]");
  await page.waitForURL("**/boas-vindas", { timeout: 15000 });
  await page.getByRole("button", { name: "Hipertrofia" }).click();
  await page.getByRole("button", { name: "Concluir perfil" }).click();
  await page.waitForURL("**/casal**", { timeout: 15000 });
}

try {
  await signup(ana, "[TESTE] Ana Juntos", `teste+ana-${stamp}@example.test`);
  await signup(beto, "[TESTE] Beto Juntos", `teste+beto-${stamp}@example.test`);
  console.log("✓ duas contas criadas");

  // Vínculo: Ana gera o convite, Beto aceita pelo código
  await ana.getByRole("button", { name: "Gerar convite" }).click();
  const codeBtn = ana.getByLabel("Copiar código do convite");
  await codeBtn.waitFor({ timeout: 10000 });
  const code = (await codeBtn.textContent()).trim();
  assert.match(code, /^[A-Z0-9]{8}$/);
  await beto.getByLabel("Código do convite").fill(code);
  await beto.getByRole("button", { name: "Aceitar" }).click();
  await beto.getByText("Vinculados").waitFor({ timeout: 15000 });
  await ana.reload();
  await ana.getByText("Vinculados").waitFor({ timeout: 15000 });
  console.log("✓ casal vinculado por código");

  // Ana cria o plano com carga inicial 40 kg
  await ana.goto(`${BASE}/planejamento`);
  await ana.getByRole("button", { name: "Novo" }).click();
  await ana.fill("#plan-title", "[TESTE] Plano Juntos");
  await ana.selectOption("#plan-split", "FULL_BODY");
  await ana.getByRole("button", { name: "Criar e editar" }).click();
  await ana.waitForURL(/\/planejamento\/[0-9a-f-]{36}$/, { timeout: 15000 });
  await ana.getByRole("button", { name: "Adicionar exercício" }).first().click();
  await ana.getByPlaceholder("Buscar exercício ou equipamento").fill("agachamento livre");
  await ana.getByRole("button", { name: /Agachamento livre/ }).click();
  await ana.getByText("Agachamento livre").first().waitFor();
  await ana.getByRole("button", { name: /Agachamento livre/ }).click();
  const load = ana.locator("label:has-text('Carga inicial') input");
  await load.fill("40");
  await load.blur();
  await ana.waitForTimeout(600);
  console.log("✓ plano criado");

  // Ana inicia a sessão conjunta
  await ana.goto(`${BASE}/juntos`);
  await ana.getByRole("button", { name: /\[TESTE\] Plano Juntos/ }).first().click();
  await ana.waitForURL(/\/juntos\/[0-9a-f-]{36}$/, { timeout: 15000 });
  await ana.getByRole("heading", { name: /Agachamento livre/i }).waitFor();
  await ana.getByText("Convite enviado").waitFor({ timeout: 10000 });
  const sessionUrl = ana.url();
  console.log("✓ sessão conjunta criada; par aparece como convidado");

  // Beto recebe e aceita
  await beto.goto(`${BASE}/juntos`);
  await beto.getByRole("link", { name: "Ver convite" }).click();
  await beto.waitForURL(sessionUrl.replace(BASE, "**"));
  await beto.getByRole("button", { name: "Entrar com o mesmo treino" }).click();
  await beto.getByRole("heading", { name: /Agachamento livre/i }).waitFor({ timeout: 15000 });
  console.log("✓ par entrou na sessão");

  // Ana vê o par entrar em tempo real (sem recarregar)
  await ana.getByText("Convite enviado").waitFor({ state: "detached", timeout: 15000 });

  // Cada um com sua carga: Ana herda 40 do próprio plano; Beto não herda nada
  assert.equal(await ana.getByLabel("Carga da série 1 em kg").inputValue(), "40");
  assert.equal(await beto.getByLabel("Carga da série 1 em kg").inputValue(), "", "carga da Ana não pode vazar para o Beto");
  console.log("✓ cargas independentes (sem cópia entre parceiros)");

  await beto.getByLabel("Carga da série 1 em kg").fill("20");
  await beto.getByLabel("Repetições da série 1").fill("12");
  await beto.getByLabel("Concluir série 1").click();
  await beto.getByText("Salvo", { exact: true }).waitFor({ timeout: 10000 });

  // Ana vê a série do Beto chegar em tempo real
  await ana.getByText("12 reps · 20 kg").waitFor({ timeout: 15000 });
  await ana.getByText("Descansando").first().waitFor({ timeout: 10000 });
  assert.equal(await ana.getByLabel("Carga da série 1 em kg").inputValue(), "40", "registro do par não altera o meu");
  await shot(ana, "01-ana-ve-beto");
  const clock = await ana.getByLabel("Tempo de treino").textContent();
  assert.notEqual(clock, "0:00", "cronômetro do treino deve avançar");
  const overflow = await ana.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 0, `página não deve rolar na horizontal (excesso ${overflow}px)`);
  console.log("✓ progresso e estado do par sincronizados em tempo real");

  await ana.getByLabel("Repetições da série 1").fill("10");
  await ana.getByLabel("Concluir série 1").click();
  await ana.getByText("Salvo", { exact: true }).waitFor({ timeout: 10000 });
  await beto.getByText("10 reps · 40 kg").waitFor({ timeout: 15000 });
  await shot(beto, "02-beto-ve-ana");

  // Recarregar no meio não duplica registros
  await beto.reload();
  await beto.getByLabel("Desmarcar série 1").waitFor({ timeout: 10000 });

  // Finalização: Ana primeiro, depois Beto
  for (const p of [ana, beto]) {
    await p.getByRole("button", { name: "Finalizar treino" }).click();
    await p.getByRole("button", { name: "Finalizar", exact: true }).click();
    await p.waitForURL(/\/historico\/.*finalizado=1/, { timeout: 15000 });
  }
  await ana.reload();
  await ana.getByText("Treinamos juntos").waitFor();
  const anaBody = await ana.textContent("main");
  assert.match(anaBody, /400 kg/); // 10×40
  assert.match(anaBody, /240 kg/); // 12×20 (do Beto)
  assert.doesNotMatch(anaBody, /ainda está treinando/);
  await shot(ana, "03-resumo");
  const betoBody = await beto.textContent("main");
  assert.match(betoBody, /240 kg/);
  console.log("✓ resumo conjunto com volumes separados (400 kg / 240 kg)");

  // Dashboard, evolução, metas e notificações com os dados do treino
  await ana.goto(`${BASE}/inicio`);
  await ana.getByText("Sua semana").waitFor();
  await ana.getByText(/1 treino juntos neste mês/).waitFor();
  await ana.getByText(/finalizou o treino/).first().waitFor();
  await shot(ana, "04-inicio");
  console.log("✓ dashboard com semana, casal e atividade do par");

  await ana.goto(`${BASE}/evolucao?periodo=4s`);
  await ana.getByText("Treinos por semana", { exact: true }).waitFor();
  await ana.getByText("Evolução de cargas").waitFor();
  assert.match(await ana.locator("figure select").first().textContent(), /Agachamento livre \(1\)/);
  await shot(ana, "05-evolucao");
  await ana.goto(`${BASE}/evolucao?aba=casal&periodo=4s`);
  await ana.getByText("Treinos juntos em 4 semanas").waitFor();
  await ana.getByText("Beto", { exact: true }).first().waitFor();
  assert.doesNotMatch(await ana.textContent("main"), /240 kg|20 kg/, "aba casal não mostra cargas absolutas do par");
  await shot(ana, "06-evolucao-casal");
  console.log("✓ evolução individual e do casal (sem cargas absolutas do par)");

  await ana.goto(`${BASE}/metas`);
  await ana.getByRole("region", { name: "Metas do casal" }).getByRole("button", { name: "Nova" }).click();
  await ana.fill("#goal-title", "[TESTE] Treinar juntos 8x");
  await ana.fill("#goal-target", "8");
  await ana.getByRole("button", { name: "Criar meta" }).click();
  await ana.getByText("[TESTE] Treinar juntos 8x").waitFor();
  await ana.getByText("/ 8 treinos").waitFor();
  assert.match(await ana.getByRole("region", { name: "Metas do casal" }).textContent(), /1\s*\/ 8 treinos/);
  await shot(ana, "07-metas");
  await beto.goto(`${BASE}/metas`);
  await beto.getByText("[TESTE] Treinar juntos 8x").waitFor();
  console.log("✓ meta do casal criada com progresso real e visível para os dois");

  await ana.goto(`${BASE}/notificacoes`);
  await ana.locator("main li").first().waitFor();
  await ana.getByRole("button", { name: "Marcar todas como lidas" }).click();
  await ana.getByLabel("Notificações", { exact: true }).waitFor({ timeout: 10000 });
  await shot(ana, "08-notificacoes");
  console.log("✓ notificações listadas e marcadas como lidas");

  console.log("\nE2E juntos: OK");
} catch (e) {
  await shot(ana, "erro-ana");
  await shot(beto, "erro-beto");
  console.error("E2E FALHOU:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
