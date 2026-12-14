import { describe, expect, it, vi } from "vitest";
import { mealTypeForHour, normalizeMealAnalysis, type MealAnalysis } from "@/lib/ai/meal";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env.server", () => ({ serverEnv: {} }));

const base: MealAnalysis = {
  is_food: true, description: "Arroz, feijão e frango", items: [{ name: "Arroz", portion: "4 colheres", calories_kcal: 160 }],
  calories_kcal: 620, calories_min: 500, calories_max: 750, protein_g: 42.26, carbs_g: 70, fat_g: 15, comment: "Clássico brasileiro 🇧🇷",
};

describe("refeições: normalização da análise", () => {
  it("mantém valores válidos e arredonda gramas", () => {
    const n = normalizeMealAnalysis(base);
    expect(n).toMatchObject({ calories_kcal: 620, calories_min: 500, calories_max: 750, protein_g: 42.3, ai_is_food: true });
    expect(n.ai_items).toHaveLength(1);
  });

  it("corrige faixa incoerente e valores fora dos limites", () => {
    const n = normalizeMealAnalysis({ ...base, calories_kcal: 800, calories_min: 900, calories_max: 100, protein_g: -5, fat_g: 99999 });
    expect(n.calories_min).toBeLessThanOrEqual(800);
    expect(n.calories_max).toBeGreaterThanOrEqual(800);
    expect(n.protein_g).toBe(0);
    expect(n.fat_g).toBe(1000);
    expect(normalizeMealAnalysis({ ...base, calories_kcal: 1e9 }).calories_kcal).toBe(10000);
  });

  it("foto que não é comida zera os números e mantém o comentário", () => {
    const n = normalizeMealAnalysis({ ...base, is_food: false, comment: "Isso é um gato, não um prato." });
    expect(n).toMatchObject({ calories_kcal: 0, calories_min: 0, calories_max: 0, protein_g: 0, ai_items: [] });
    expect(n.ai_comment).toMatch(/gato/);
  });

  it("sugere o tipo de refeição pela hora", () => {
    expect(mealTypeForHour(7)).toBe("cafe");
    expect(mealTypeForHour(12)).toBe("almoco");
    expect(mealTypeForHour(16)).toBe("lanche");
    expect(mealTypeForHour(20)).toBe("jantar");
    expect(mealTypeForHour(2)).toBe("lanche");
  });
});

describe("refeições: requisição ao provedor", () => {
  it("envia a imagem, pede saída estruturada e esforço baixo", async () => {
    const { AnthropicProvider } = await import("@/lib/ai/anthropic");
    let body: Record<string, any> = {}; // eslint-disable-line @typescript-eslint/no-explicit-any -- corpo JSON livre
    const fetchImpl = (async (_u: unknown, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response(JSON.stringify({
        id: "msg_test", type: "message", role: "assistant", model: "claude-opus-5-5", stop_reason: "end_turn", stop_sequence: null,
        content: [{ type: "text", text: JSON.stringify(base) }], usage: { input_tokens: 1, output_tokens: 1 },
      }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const out = await new AnthropicProvider("k", "claude-opus-5-5", fetchImpl)
      .analyzeMeal({ imageBase64: "AAAA", mediaType: "image/jpeg", mealType: "Almoço", note: "2 conchas de feijão" });
    expect(out?.calories_kcal).toBe(620);
    const content = body.messages[0].content;
    expect(content[0]).toEqual({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "AAAA" } });
    expect(content[1].text).toContain("2 conchas de feijão");
    expect(body.output_config.effort).toBe("low");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.system[0].text).toMatch(/nunca com a pessoa/);
  });
});
