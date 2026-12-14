/**
 * Análise de foto de refeição: formato da resposta da IA, instruções e
 * normalização. Puro (sem dependências de servidor) para ser testável.
 */
import * as z from "zod/v4";

export const MEAL_TYPES = {
  cafe: "Café da manhã",
  almoco: "Almoço",
  lanche: "Lanche",
  jantar: "Jantar",
  outro: "Outro",
} as const;
export type MealType = keyof typeof MEAL_TYPES;

/** Sugestão de tipo pela hora local (o usuário pode trocar). */
export function mealTypeForHour(hour: number): MealType {
  if (hour >= 5 && hour < 10) return "cafe";
  if (hour >= 11 && hour < 15) return "almoco";
  if (hour >= 18 && hour < 23) return "jantar";
  return "lanche";
}

export const MealAnalysis = z.object({
  is_food: z.boolean().describe("A foto mostra comida ou bebida?"),
  description: z.string().describe("Descrição curta do prato em português do Brasil"),
  items: z
    .array(z.object({ name: z.string(), portion: z.string(), calories_kcal: z.number() }))
    .describe("Itens identificados com porção estimada"),
  calories_kcal: z.number().describe("Estimativa total de calorias (kcal)"),
  calories_min: z.number().describe("Limite inferior plausível (kcal)"),
  calories_max: z.number().describe("Limite superior plausível (kcal)"),
  protein_g: z.number(),
  carbs_g: z.number(),
  fat_g: z.number(),
  comment: z.string().describe("Comentário curto, leve e bem-humorado sobre o prato"),
});
export type MealAnalysis = z.infer<typeof MealAnalysis>;

export const MEAL_SYSTEM_PROMPT = `Você analisa fotos de refeições para o app "Treino dos Mores", usado por um casal que treina junto.

Tarefa: identificar o que há no prato, estimar porções, calorias e macronutrientes, e escrever um comentário curto e divertido.

Estimativas:
- Seja realista e use porções típicas brasileiras quando não houver referência de tamanho.
- Informe uma faixa plausível (calories_min a calories_max) que contenha a estimativa principal.
- Se a observação do usuário trouxer informação (quantidade, ingredientes), use-a.
- Se a foto não mostrar comida nem bebida, use is_food=false, zeros nos números e itens vazios.

Comentário (campo "comment"), em português do Brasil, no máximo 2 frases:
- Leve, carinhoso e engraçado, como um amigo zoando de boa. Pode usar 1 emoji.
- Brinque com o prato, a apresentação, a combinação ou a situação, nunca com a pessoa.
- Proibido: comentar corpo, peso ou aparência; culpar, moralizar ou chamar comida de "errada" ou "proibida";
  incentivar restrição, compensação ou jejum; falar de doenças ou dar conselho médico.
- Se houver pessoas na foto, ignore-as.
- Se não for comida, faça uma piada leve sobre isso.

Responda apenas no formato estruturado solicitado.`;

const clampInt = (v: number, max = 10000) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0);
const clampG = (v: number) => (Number.isFinite(v) ? Math.min(1000, Math.max(0, Math.round(v * 10) / 10)) : 0);

/** Garante valores dentro dos limites do banco e uma faixa coerente. */
export function normalizeMealAnalysis(a: MealAnalysis) {
  const kcal = a.is_food ? clampInt(a.calories_kcal) : 0;
  let min = a.is_food ? clampInt(a.calories_min) : 0;
  let max = a.is_food ? clampInt(a.calories_max) : 0;
  if (min > kcal) min = kcal;
  if (max < kcal) max = kcal;
  return {
    ai_is_food: a.is_food,
    ai_description: a.description.trim().slice(0, 600) || null,
    ai_items: a.is_food
      ? a.items.slice(0, 20).map((i) => ({ name: i.name.slice(0, 80), portion: i.portion.slice(0, 60), calories_kcal: clampInt(i.calories_kcal) }))
      : [],
    calories_kcal: kcal,
    calories_min: min,
    calories_max: max,
    protein_g: a.is_food ? clampG(a.protein_g) : 0,
    carbs_g: a.is_food ? clampG(a.carbs_g) : 0,
    fat_g: a.is_food ? clampG(a.fat_g) : 0,
    ai_comment: a.comment.trim().slice(0, 600) || null,
  };
}
