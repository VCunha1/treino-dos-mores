"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { MessageSquare, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";
import { deleteConversationAction } from "./actions";

export function ConversationList({ items, currentId }: { items: { id: string; title: string; when: string }[]; currentId: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <nav aria-label="Conversas" className="grid gap-2">
      <Button asChild variant="secondary" size="sm"><Link href="/coach"><Plus /> Nova conversa</Link></Button>
      {items.length === 0 ? (
        <p className="px-1 text-xs text-subtle">Nenhuma conversa ainda.</p>
      ) : (
        <ul className="grid gap-1">
          {items.map((c) => (
            <li key={c.id} className={cn("group flex items-center gap-1 rounded-[var(--radius-md)]", c.id === currentId ? "bg-card" : "hover:bg-card/60")}>
              <Link href={`/coach?c=${c.id}`} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-sm" aria-current={c.id === currentId ? "page" : undefined}>
                <MessageSquare className="size-4 shrink-0 text-subtle" />
                <span className="min-w-0 flex-1 truncate">{c.title}</span>
                <span className="shrink-0 text-[0.7rem] text-subtle">{c.when}</span>
              </Link>
              <ConfirmDialog
                trigger={<Button variant="ghost" size="icon-sm" aria-label={`Excluir conversa ${c.title}`} disabled={pending}><Trash2 /></Button>}
                title="Excluir conversa?"
                description="A conversa será excluída. Alterações que você já aplicou ao planejamento continuam."
                confirmLabel="Excluir"
                onConfirm={() => start(async () => {
                  const res = await deleteConversationAction(c.id);
                  if (!res.ok) { toast.error(res.error); return; }
                  toast.success("Conversa excluída.");
                  if (c.id === currentId) router.push("/coach");
                })}
              />
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
