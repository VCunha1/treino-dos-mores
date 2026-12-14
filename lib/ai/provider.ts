import "server-only";
import { serverEnv } from "@/lib/env.server";
import type { CoachOutput } from "./schema";
import type { MealAnalysis } from "./meal";

export type CoachTurn = { role: "user" | "assistant"; content: string };

/** Contrato de um provedor de IA. Para trocar de provedor, implemente esta interface. */
export interface AIProvider {
  readonly name: string;
  readonly model: string;
  coach(input: { system: string; context: string; history: CoachTurn[]; message: string }): Promise<CoachOutput>;
  /** Analisa a foto de uma refeição. Retorna null se o modelo recusar. */
  analyzeMeal(input: { imageBase64: string; mediaType: "image/jpeg" | "image/png" | "image/webp"; mealType: string; note: string | null }): Promise<MealAnalysis | null>;
}

/** Provedor não configurado ou chave inválida. */
export class AIUnavailableError extends Error {}
/** Falha com mensagem própria para o usuário (sem detalhes internos). */
export class AIUserFacingError extends Error {}

export type AIStatus = { configured: true; provider: string; model: string } | { configured: false; reason: string };

/** Estado da configuração, sem expor chaves. */
export function aiStatus(): AIStatus {
  if (serverEnv.aiProvider !== "anthropic") {
    return { configured: false, reason: `Provedor de IA "${serverEnv.aiProvider}" não suportado nesta versão. Use AI_PROVIDER=anthropic.` };
  }
  if (!serverEnv.anthropicApiKey) {
    return { configured: false, reason: "A chave do provedor de IA (ANTHROPIC_API_KEY) não está configurada no servidor." };
  }
  if (!serverEnv.supabaseServiceRoleKey) {
    return { configured: false, reason: "SUPABASE_SERVICE_ROLE_KEY não está configurada no servidor (necessária para gravar as respostas do AI Coach)." };
  }
  return { configured: true, provider: "anthropic", model: serverEnv.aiModel || DEFAULT_ANTHROPIC_MODEL };
}

export const DEFAULT_ANTHROPIC_MODEL = "claude-opus-5-5";

export async function getAIProvider(): Promise<AIProvider> {
  const status = aiStatus();
  if (!status.configured) throw new AIUnavailableError(status.reason);
  const { AnthropicProvider } = await import("./anthropic");
  return new AnthropicProvider(serverEnv.anthropicApiKey, status.model);
}
