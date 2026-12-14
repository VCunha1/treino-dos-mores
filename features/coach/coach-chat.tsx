"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Bot, Database, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { sendCoachMessageAction } from "./actions";
import { SuggestionCard, type SuggestionView } from "./suggestion-card";

export type CategoryInfo = { key: string; label: string; description: string; default: boolean; disabledReason?: string };
export type MessageView = { id: string; role: string; content: string; context_used: string[] };

const STARTERS = [
  "Como está minha frequência nas últimas semanas?",
  "Em quais exercícios eu evoluí mais?",
  "Sugira ajustes no meu planejamento para hipertrofia.",
  "Estou estagnado no agachamento. O que posso mudar?",
];

export function CoachChat({
  conversationId, messages, suggestions, categories, categoryLabels, canSend,
}: {
  canSend: boolean;
  conversationId: string | null;
  messages: MessageView[];
  suggestions: (SuggestionView & { message_id: string | null })[];
  categories: CategoryInfo[];
  categoryLabels: Record<string, string>;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>(() => categories.filter((c) => c.default && !c.disabledReason).map((c) => c.key));
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length, pendingText]);

  function send(message: string) {
    const m = message.trim();
    if (!m || pending) return;
    setPendingText(m);
    setText("");
    start(async () => {
      let res: Awaited<ReturnType<typeof sendCoachMessageAction>>;
      try {
        res = await sendCoachMessageAction({ conversationId, message: m, categories: selected as never });
      } catch {
        // Falha de rede ou tempo esgotado no servidor: avisa em vez de sumir em silêncio.
        res = { ok: false, error: "A resposta demorou demais ou a conexão caiu. Tente novamente." };
      }
      setPendingText(null);
      if (!res.ok) { toast.error(res.error); setText(m); return; }
      if (!conversationId && res.data) router.replace(`/coach?c=${res.data.conversationId}`, { scroll: false });
    });
  }

  const byMessage = new Map<string, typeof suggestions>();
  for (const s of suggestions) {
    const k = s.message_id ?? "";
    byMessage.set(k, [...(byMessage.get(k) ?? []), s]);
  }

  return (
    <div className="grid gap-4">
      {canSend && <details className="rounded-[var(--radius-lg)] border border-border/70 bg-card p-4" open={messages.length === 0}>
        <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
          <Database className="size-4 text-primary" /> Dados que o Coach pode usar ({selected.length})
        </summary>
        <p className="mt-2 text-xs text-muted">Só o que estiver marcado é enviado ao provedor de IA nesta mensagem. Dados do seu par nunca são enviados.</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {categories.map((c) => {
            const on = selected.includes(c.key);
            return (
              <li key={c.key}>
                <label className={cn("flex items-start gap-3 rounded-[var(--radius-md)] border p-3 text-sm", on ? "border-primary/50 bg-primary/5" : "border-border", c.disabledReason && "opacity-60")}>
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-[#E5AE36]"
                    checked={on}
                    disabled={!!c.disabledReason}
                    onChange={(e) => setSelected(e.target.checked ? [...selected, c.key] : selected.filter((k) => k !== c.key))}
                  />
                  <span>
                    <span className="block font-medium">{c.label}</span>
                    <span className="block text-xs text-muted">{c.disabledReason ?? c.description}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </details>}

      <section aria-label="Conversa" aria-live="polite" className="grid gap-3">
        {canSend && messages.length === 0 && !pendingText && (
          <div className="grid gap-2">
            <p className="text-sm text-muted">Sugestões para começar:</p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} disabled={pending}
                  className="rounded-full border border-border px-3 py-1.5 text-left text-sm text-muted transition-colors hover:border-primary/60 hover:text-foreground">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className="grid gap-2">
            <Bubble role={m.role} content={m.content} />
            {m.role === "assistant" && m.context_used.length > 0 && (
              <p className="flex items-center gap-1 pl-1 text-[0.7rem] text-subtle">
                <ShieldCheck className="size-3" /> Dados usados: {m.context_used.map((k) => categoryLabels[k] ?? k).join(", ")}
              </p>
            )}
            {(byMessage.get(m.id) ?? []).map((s) => <SuggestionCard key={s.id} s={s} />)}
          </div>
        ))}
        {pendingText && (
          <>
            <Bubble role="user" content={pendingText} />
            <div className="flex items-center gap-2 text-sm text-muted">
              <Bot className="size-4 animate-pulse-soft text-primary" /> Analisando seus dados…
            </div>
          </>
        )}
        <div ref={endRef} />
      </section>

      {canSend && <form
        className="sticky bottom-24 z-10 flex items-end gap-2 rounded-[var(--radius-lg)] border border-border bg-surface/95 p-2 backdrop-blur lg:bottom-4"
        onSubmit={(e) => { e.preventDefault(); send(text); }}
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
          placeholder="Pergunte sobre seu treino…"
          aria-label="Mensagem para o AI Coach"
          rows={1}
          maxLength={2000}
          className="max-h-40 min-h-11 resize-none border-0 bg-transparent"
        />
        <Button type="submit" size="icon" aria-label="Enviar" loading={pending} disabled={!text.trim()}><Send /></Button>
      </form>}
      {conversationId && (
        <p className="text-center text-xs text-subtle"><Link href="/coach" className="underline-offset-2 hover:underline">Nova conversa</Link></p>
      )}
    </div>
  );
}

function Bubble({ role, content }: { role: string; content: string }) {
  const mine = role === "user";
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div className={cn(
        "max-w-[88%] whitespace-pre-line rounded-[var(--radius-lg)] px-4 py-3 text-sm leading-relaxed",
        mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border border-border/70 bg-card",
      )}>
        {!mine && <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary"><Bot className="size-3.5" /> AI Coach</p>}
        {content}
      </div>
    </div>
  );
}
