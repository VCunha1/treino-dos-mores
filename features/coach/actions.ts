"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { COACH_SYSTEM_PROMPT } from "@/lib/ai/prompt";
import { AIUnavailableError, AIUserFacingError, getAIProvider } from "@/lib/ai/provider";
import { normalizeOperations, type ModelOperation } from "@/lib/ai/schema";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { buildCoachContext, CONTEXT_CATEGORIES, getOwnActivePlans, planShape, type ContextCategory } from "@/services/coach";
import { friendlyError, type ActionResult } from "@/utils/errors";

const MAX_MESSAGES_PER_HOUR = 30;
const categoryKeys = Object.keys(CONTEXT_CATEGORIES) as [ContextCategory, ...ContextCategory[]];

const sendSchema = z.object({
  conversationId: z.uuid().nullable(),
  message: z.string().trim().min(1, "Escreva uma mensagem.").max(2000, "Mensagem muito longa (máx. 2000 caracteres)."),
  categories: z.array(z.enum(categoryKeys)).max(categoryKeys.length),
});

export async function sendCoachMessageAction(input: z.input<typeof sendSchema>): Promise<ActionResult<{ conversationId: string }>> {
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { message, categories } = parsed.data;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sessão expirada. Entre novamente." };

  let provider;
  try {
    provider = await getAIProvider();
  } catch (e) {
    return { ok: false, error: e instanceof AIUnavailableError ? e.message : "AI Coach indisponível." };
  }

  // Limite simples de uso por usuário
  const { count } = await supabase.from("ai_messages").select("id", { count: "exact", head: true })
    .eq("user_id", auth.user.id).eq("role", "user").gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if ((count ?? 0) >= MAX_MESSAGES_PER_HOUR) return { ok: false, error: "Você atingiu o limite de mensagens por hora. Tente mais tarde." };

  // Conversa (a RLS garante que é do usuário)
  let conversationId = parsed.data.conversationId;
  let history: { role: "user" | "assistant"; content: string }[] = [];
  if (conversationId) {
    const { data: conv } = await supabase.from("ai_conversations").select("id").eq("id", conversationId).maybeSingle();
    if (!conv) return { ok: false, error: "Conversa não encontrada." };
    const { data: msgs } = await supabase.from("ai_messages").select("role, content").eq("conversation_id", conversationId)
      .order("created_at", { ascending: false }).limit(12);
    history = (msgs ?? []).reverse().map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  }

  const ctx = await buildCoachContext(categories);
  let output;
  try {
    output = await provider.coach({ system: COACH_SYSTEM_PROMPT, context: ctx.context, history, message });
  } catch (e) {
    // Sem detalhes do provedor nos logs além do tipo; nunca os dados do usuário.
    // Status e tipo do erro da API ajudam a diagnosticar (chave, créditos, modelo) sem expor conteúdo.
    const status = typeof e === "object" && e && "status" in e ? (e as { status?: unknown }).status : undefined;
    const apiType = typeof e === "object" && e && "error" in e ? (e as { error?: { error?: { type?: string } } }).error?.error?.type : undefined;
    console.error("[coach] falha no provedor:", e instanceof Error ? e.name : "erro", status ?? "", apiType ?? "");
    const known = e instanceof AIUnavailableError || e instanceof AIUserFacingError;
    return { ok: false, error: known ? e.message : "Não foi possível obter resposta do AI Coach. Tente novamente." };
  }

  if (!conversationId) {
    const { data: conv, error } = await supabase.from("ai_conversations").insert({ title: message.slice(0, 80) }).select("id").single();
    if (error) return { ok: false, error: friendlyError(error) };
    conversationId = conv.id;
  }
  const { error: userErr } = await supabase.from("ai_messages").insert({ conversation_id: conversationId, role: "user", content: message, context_used: ctx.used });
  if (userErr) return { ok: false, error: friendlyError(userErr) };
  // Resposta da IA e sugestão: gravadas pelo servidor (o cliente não pode forjá-las).
  // A conversa já foi verificada como do usuário pela RLS acima.
  const server = createAdminClient();
  const { data: assistant, error: asstErr } = await server.from("ai_messages")
    .insert({ user_id: auth.user.id, conversation_id: conversationId, role: "assistant", content: output.reply.slice(0, 20000), context_used: ctx.used, provider: provider.name, model: provider.model })
    .select("id").single();
  if (asstErr) return { ok: false, error: friendlyError(asstErr) };

  // Sugestão: só para planejamentos do próprio usuário, com IDs validados
  if (output.suggestion) {
    const plan = ctx.plans.find((p) => p.id === output.suggestion!.plan_id);
    if (plan) {
      const ops = normalizeOperations(output.suggestion.operations, planShape(plan), ctx.catalog);
      if (ops.length > 0) {
        await server.from("ai_suggestions").insert({
          user_id: auth.user.id,
          conversation_id: conversationId,
          message_id: assistant.id,
          plan_id: plan.id,
          title: output.suggestion.title.slice(0, 160) || "Sugestão de ajuste",
          rationale: output.suggestion.rationale.slice(0, 4000) || null,
          changes: { operations: ops },
        });
      }
    }
  }
  await supabase.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
  refresh();
  return { ok: true, data: { conversationId } };
}

const editedOp = z.object({
  index: z.number().int().min(0),
  include: z.boolean(),
  fields: z.record(z.string(), z.number().nullable()).optional(),
});

/**
 * Aplicar (com ou sem edição) ou recusar. A aplicação acontece somente aqui, por
 * ação explícita, e no banco via decide_ai_suggestion (transação + RLS).
 */
export async function decideSuggestionAction(
  suggestionId: string,
  accept: boolean,
  edits?: z.input<typeof editedOp>[],
): Promise<ActionResult> {
  if (!z.uuid().safeParse(suggestionId).success) return { ok: false, error: "Sugestão inválida." };
  const supabase = await createClient();
  let edited: unknown = null;

  if (accept && edits) {
    const parsedEdits = z.array(editedOp).max(40).safeParse(edits);
    if (!parsedEdits.success) return { ok: false, error: "Edição inválida." };
    const { data: s } = await supabase.from("ai_suggestions").select("plan_id, changes, status").eq("id", suggestionId).maybeSingle();
    if (!s) return { ok: false, error: "Sugestão não encontrada." };
    const ops = ((s.changes as { operations?: Record<string, unknown>[] })?.operations ?? []);
    const byIndex = new Map(parsedEdits.data.map((e) => [e.index, e]));
    // Reconstrói no formato do modelo e revalida contra o estado atual do plano
    const asModel: ModelOperation[] = ops.flatMap((op, i) => {
      const e = byIndex.get(i);
      if (e && !e.include) return [];
      const f = { ...((op.fields as Record<string, unknown>) ?? op), ...(e?.fields ?? {}) } as Record<string, unknown>;
      const num = (k: string) => (typeof f[k] === "number" ? (f[k] as number) : null);
      return [{
        op: op.op as ModelOperation["op"],
        plan_exercise_id: (op.plan_exercise_id as string) ?? null,
        plan_day_id: (op.plan_day_id as string) ?? null,
        exercise_id: (op.exercise_id as string) ?? null,
        sets: num("sets"), reps_min: num("reps_min"), reps_max: num("reps_max"),
        initial_load_kg: num("initial_load_kg"), rest_seconds: num("rest_seconds"),
        notes: typeof f.notes === "string" ? f.notes : null,
      }];
    });
    const { data: auth } = await supabase.auth.getUser();
    const plan = (await getOwnActivePlans(supabase, auth.user?.id ?? "")).find((p) => p.id === s.plan_id);
    if (!plan) return { ok: false, error: "O planejamento não está mais ativo." };
    const ids = asModel.flatMap((o) => (o.exercise_id ? [o.exercise_id] : []));
    const { data: ex } = ids.length ? await supabase.from("exercises").select("id").in("id", ids) : { data: [] as { id: string }[] };
    const normalized = normalizeOperations(asModel, planShape(plan), new Set((ex ?? []).map((e) => e.id)));
    if (normalized.length === 0) return { ok: false, error: "Nenhuma alteração válida para aplicar. Você pode recusar a sugestão." };
    edited = { operations: normalized };
  }

  const { error } = await supabase.rpc("decide_ai_suggestion", {
    p_suggestion_id: suggestionId,
    p_accept: accept,
    ...(edited ? { p_edited_changes: edited as never } : {}),
  });
  if (error) return { ok: false, error: friendlyError(error) };
  refresh();
  return { ok: true, message: accept ? "Alterações aplicadas ao planejamento." : "Sugestão recusada." };
}

export async function deleteConversationAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Conversa inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("ai_conversations").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: friendlyError(error) };
  if (!data?.length) return { ok: false, error: "Conversa não encontrada." };
  refresh();
  return { ok: true };
}
