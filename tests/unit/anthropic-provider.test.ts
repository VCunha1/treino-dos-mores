import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env.server", () => ({ serverEnv: {} }));

const { AnthropicProvider } = await import("@/lib/ai/anthropic");
const { AIUnavailableError } = await import("@/lib/ai/provider");

/** Intercepta a requisição localmente: nenhuma chamada de rede é feita. */
function stub(status: number, payload: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- corpo JSON livre da requisição
  const calls: { headers: Record<string, string>; body: Record<string, any> }[] = [];
  const fetchImpl = (async (_url: unknown, init: RequestInit) => {
    const h = init.headers instanceof Headers ? Object.fromEntries(init.headers) : (init.headers as Record<string, string>);
    calls.push({ headers: h, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const message = (text: string, stop_reason = "end_turn") => ({
  id: "msg_test", type: "message", role: "assistant", model: "claude-opus-5-5", stop_reason, stop_sequence: null,
  content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 },
});

describe("provedor Anthropic", () => {
  it("monta a requisição com saída estruturada, fallback e dados só na mensagem", async () => {
    const { calls, fetchImpl } = stub(200, message(JSON.stringify({ reply: "Bom trabalho!", suggestion: null })));
    const p = new AnthropicProvider("chave-de-teste", "claude-opus-5-5", fetchImpl);
    const out = await p.coach({ system: "SISTEMA", context: "CONTEXTO", history: [{ role: "user", content: "a" }, { role: "assistant", content: "b" }], message: "pergunta" });
    expect(out).toEqual({ reply: "Bom trabalho!", suggestion: null });
    const { body, headers } = calls[0];
    expect(headers["anthropic-beta"]).toContain("server-side-fallback-2026-07-01");
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.fallbacks).toBe("default");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(Object.keys(body.output_config.format.schema.properties)).toEqual(["reply", "suggestion"]);
    expect(body.system[0]).toMatchObject({ text: "SISTEMA", cache_control: { type: "ephemeral" } });
    expect(body.messages).toHaveLength(3);
    expect(body.messages[2].content).toContain("<dados_autorizados>\nCONTEXTO\n</dados_autorizados>");
    expect(body).not.toHaveProperty("thinking");
  });

  it("recusa de segurança vira resposta neutra, sem sugestão", async () => {
    const { fetchImpl } = stub(200, { ...message(""), content: [], stop_reason: "refusal" });
    const out = await new AnthropicProvider("k", "claude-opus-5-5", fetchImpl).coach({ system: "", context: "", history: [], message: "x" });
    expect(out.suggestion).toBeNull();
    expect(out.reply).toMatch(/Não posso ajudar/);
  });

  it("chave inválida vira erro de configuração", async () => {
    const { fetchImpl } = stub(401, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } });
    await expect(new AnthropicProvider("k", "claude-opus-5-5", fetchImpl).coach({ system: "", context: "", history: [], message: "x" }))
      .rejects.toBeInstanceOf(AIUnavailableError);
  });
});
