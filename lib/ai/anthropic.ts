import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AIUnavailableError, AIUserFacingError, type AIProvider, type CoachTurn } from "./provider";
import { CoachOutput } from "./schema";
import { MEAL_SYSTEM_PROMPT, MealAnalysis } from "./meal";

/** Provedor Anthropic (SDK oficial). A chave só existe no servidor. */
export class AnthropicProvider implements AIProvider {
  readonly name = "anthropic";
  private client: Anthropic;

  /** `fetchImpl` existe apenas para testes (interceptar a requisição sem rede). */
  private keyHint: string;

  constructor(apiKey: string, readonly model: string, fetchImpl?: typeof fetch) {
    // Diagnóstico sem expor a chave: só o tipo (prefixo público) e o tamanho.
    const kind = apiKey.startsWith("sk-ant-api") ? "começa com sk-ant-api, como deve ser"
      : apiKey.startsWith("sk-ant-admin") ? "é uma chave de ADMIN (não serve; crie uma chave de API comum)"
      : apiKey.startsWith("sk-ant-") ? "começa com sk-ant-, mas não é uma chave de API comum"
      : "NÃO começa com sk-ant- (o valor colado não é uma chave da Anthropic)";
    this.keyHint = `A chave salva ${kind} e tem ${apiKey.length} caracteres; uma chave normal tem cerca de 108.`;
    this.client = new Anthropic({ apiKey, timeout: 120_000, maxRetries: fetchImpl ? 0 : 2, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
  }

  async coach(input: { system: string; context: string; history: CoachTurn[]; message: string }): Promise<CoachOutput> {
    try {
      const response = await this.client.beta.messages.parse({
        model: this.model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        // Se um classificador de segurança recusar, o servidor tenta o modelo de reserva recomendado.
        fallbacks: "default",
        output_config: { effort: "medium", format: betaZodOutputFormat(CoachOutput) },
        // Instruções fixas primeiro (cacheáveis); dados do usuário vão na mensagem.
        system: [{ type: "text", text: input.system, cache_control: { type: "ephemeral" } }],
        messages: [
          ...input.history.map((t) => ({ role: t.role, content: t.content })),
          { role: "user", content: `<dados_autorizados>\n${input.context}\n</dados_autorizados>\n\n${input.message}` },
        ],
      });
      if (response.stop_reason === "refusal") {
        return { reply: "Não posso ajudar com esse pedido. Posso ajudar com dúvidas sobre o seu treino e o seu planejamento.", suggestion: null };
      }
      if (response.stop_reason === "max_tokens" || !response.parsed_output) {
        throw new AIUserFacingError("A resposta do AI Coach veio incompleta. Tente reformular ou dividir a pergunta.");
      }
      return response.parsed_output;
    } catch (e) {
      throw this.mapError(e);
    }
  }

  /** Converte erros da API em mensagens para o usuário, sem detalhes internos. */
  private mapError(e: unknown): unknown {
    if (e instanceof Anthropic.AuthenticationError) {
      return new AIUnavailableError(`A chave do provedor de IA é inválida (401). ${this.keyHint}`);
    }
    if (e instanceof Anthropic.PermissionDeniedError) {
      return new AIUnavailableError("A chave do provedor de IA não tem permissão para este recurso (403).");
    }
    if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message)) {
      return new AIUnavailableError("A conta da IA está sem créditos. Adicione créditos em console.anthropic.com (Billing).");
    }
    if (e instanceof Anthropic.RateLimitError) return new AIUserFacingError("A IA está com muitas solicitações. Tente novamente em instantes.");
    if (e instanceof Anthropic.APIConnectionError) return new AIUserFacingError("Não foi possível conectar ao provedor de IA.");
    return e;
  }

  async analyzeMeal(input: { imageBase64: string; mediaType: "image/jpeg" | "image/png" | "image/webp"; mealType: string; note: string | null }): Promise<MealAnalysis | null> {
    try {
      const response = await this.client.beta.messages.parse({
        model: this.model,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(MealAnalysis) },
        system: [{ type: "text", text: MEAL_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: input.mediaType, data: input.imageBase64 } },
            { type: "text", text: `Tipo de refeição: ${input.mealType}.${input.note ? `\nObservação do usuário: ${input.note}` : ""}` },
          ],
        }],
      });
      if (response.stop_reason === "refusal") return null;
      if (response.stop_reason === "max_tokens" || !response.parsed_output) {
        throw new AIUserFacingError("A análise veio incompleta. Tente analisar de novo.");
      }
      return response.parsed_output;
    } catch (e) {
      throw this.mapError(e);
    }
  }
}
