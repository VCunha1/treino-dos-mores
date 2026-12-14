import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AIUnavailableError, AIUserFacingError, type AIProvider, type CoachTurn } from "./provider";
import { CoachOutput } from "./schema";

/** Provedor Anthropic (SDK oficial). A chave só existe no servidor. */
export class AnthropicProvider implements AIProvider {
  readonly name = "anthropic";
  private client: Anthropic;

  /** `fetchImpl` existe apenas para testes (interceptar a requisição sem rede). */
  constructor(apiKey: string, readonly model: string, fetchImpl?: typeof fetch) {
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
      if (e instanceof Anthropic.AuthenticationError) {
        throw new AIUnavailableError("A chave do provedor de IA é inválida (401). Confira ANTHROPIC_API_KEY na Vercel.");
      }
      if (e instanceof Anthropic.PermissionDeniedError) {
        throw new AIUnavailableError("A chave do provedor de IA não tem permissão para este recurso (403).");
      }
      if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message)) {
        throw new AIUnavailableError("A conta da IA está sem créditos. Adicione créditos em console.anthropic.com (Billing).");
      }
      if (e instanceof Anthropic.RateLimitError) throw new AIUserFacingError("O AI Coach está com muitas solicitações. Tente novamente em instantes.");
      if (e instanceof Anthropic.APIConnectionError) throw new AIUserFacingError("Não foi possível conectar ao provedor de IA.");
      throw e;
    }
  }
}
