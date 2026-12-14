import type { Metadata } from "next";
import { Bot } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Notice } from "@/components/ui/states";
import { CoachChat, type CategoryInfo } from "@/features/coach/coach-chat";
import { ConversationList } from "@/features/coach/conversation-list";
import { COACH_DISCLAIMER } from "@/lib/ai/prompt";
import { aiStatus } from "@/lib/ai/provider";
import { CONTEXT_CATEGORIES, getCoachPage } from "@/services/coach";
import { formatRelative } from "@/utils/format";

export const metadata: Metadata = { title: "AI Coach" };

// Respostas da IA podem levar mais de um minuto; o padrão da plataforma pode ser menor.
export const maxDuration = 300;

export default async function Page({ searchParams }: PageProps<"/coach">) {
  const sp = await searchParams;
  const requested = typeof sp.c === "string" && /^[0-9a-f-]{36}$/.test(sp.c) ? sp.c : null;
  const d = await getCoachPage(requested);
  const status = aiStatus();

  const categories: CategoryInfo[] = Object.entries(CONTEXT_CATEGORIES).map(([key, c]) => ({
    key, label: c.label, description: c.description, default: c.default,
    disabledReason: key === "ciclo" && !d.cycleAvailable
      ? "Indisponível: ative o Cycle Sync e permita o uso pela IA nas preferências do módulo."
      : undefined,
  }));
  const labels = Object.fromEntries(Object.entries(CONTEXT_CATEGORIES).map(([k, c]) => [k, c.label]));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader eyebrow="Análises com seus dados" title="AI Coach" description="Pergunte sobre sua evolução e receba sugestões de ajuste. Nada é alterado sem a sua confirmação." />
      <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="order-2 lg:order-1">
          <details className="lg:hidden" open={false}>
            <summary className="mb-2 cursor-pointer text-sm font-semibold text-muted">Conversas ({d.conversations.length})</summary>
            <ConversationList items={d.conversations.map((c) => ({ id: c.id, title: c.title, when: formatRelative(c.updated_at) }))} currentId={d.current?.id ?? null} />
          </details>
          <div className="hidden lg:block">
            <ConversationList items={d.conversations.map((c) => ({ id: c.id, title: c.title, when: formatRelative(c.updated_at) }))} currentId={d.current?.id ?? null} />
          </div>
        </aside>
        <div className="order-1 grid min-w-0 content-start gap-4 lg:order-2">
          {!status.configured && (
            <Notice tone="warning">
              <span className="flex items-start gap-2">
                <Bot className="mt-0.5 size-4 shrink-0" />
                <span><strong>AI Coach não configurado.</strong> {status.reason} Enquanto isso, nenhuma resposta é gerada. Suas conversas anteriores continuam disponíveis.</span>
              </span>
            </Notice>
          )}
          {requested && !d.current && <Notice tone="warning">Conversa não encontrada.</Notice>}
          {status.configured || d.messages.length > 0 ? (
            <CoachChat
              key={d.current?.id ?? "new"}
              conversationId={d.current?.id ?? null}
              messages={d.messages}
              suggestions={d.suggestions}
              categories={categories}
              categoryLabels={labels}
              canSend={status.configured}
            />
          ) : null}
          <p className="text-xs text-subtle">{COACH_DISCLAIMER}</p>
        </div>
      </div>
    </div>
  );
}
