"use client";
import Link from "next/link";
import { useTransition } from "react";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/states";
import { NOTIFICATIONS_CHANGED } from "@/components/layout/notification-bell";
import { cn } from "@/lib/utils";
import { clearReadNotificationsAction, markAllNotificationsReadAction, markNotificationReadAction } from "./actions";

export type NotificationItem = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  when: string;
};

export function NotificationList({ items }: { items: NotificationItem[] }) {
  const [pending, start] = useTransition();
  const unread = items.filter((i) => !i.read_at).length;
  const hasRead = items.some((i) => i.read_at);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, success?: string) {
    start(async () => {
      const res = await fn();
      if (!res.ok) { toast.error(res.error); return; }
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
      if (success) toast.success(success);
    });
  }

  if (items.length === 0) {
    return <EmptyState icon={Bell} title="Nenhuma notificação" description="Avisos sobre o seu par, convites e planos aparecem aqui." />;
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" disabled={pending || unread === 0} onClick={() => run(markAllNotificationsReadAction, "Tudo marcado como lido.")}>
          <CheckCheck /> Marcar todas como lidas
        </Button>
        {hasRead && (
          <ConfirmDialog
            trigger={<Button variant="ghost" size="sm" disabled={pending}><Trash2 /> Limpar lidas</Button>}
            title="Limpar notificações lidas?"
            description="As notificações já lidas serão excluídas. Esta ação não pode ser desfeita."
            confirmLabel="Limpar"
            onConfirm={() => run(clearReadNotificationsAction, "Notificações lidas removidas.")}
          />
        )}
      </div>
      <ul className="grid gap-2">
        {items.map((n) => {
          const content = (
            <>
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className={cn("block", n.read_at ? "text-muted" : "font-semibold")}>{n.title}</span>
                {n.body && <span className="block text-sm text-muted">{n.body}</span>}
              </span>
              <span className="shrink-0 text-xs text-subtle">{n.when}</span>
              {!n.read_at && <span className="sr-only">(não lida)</span>}
            </>
          );
          const cls = cn(
            "flex w-full items-start gap-3 rounded-[var(--radius-lg)] border p-4 text-left transition-colors hover:bg-card-hover",
            n.read_at ? "border-border/50 bg-surface" : "border-primary/30 bg-card",
          );
          const markRead = () => {
            if (!n.read_at) void markNotificationReadAction(n.id).then(() => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED)));
          };
          return (
            <li key={n.id}>
              {n.link && n.link.startsWith("/") ? (
                <Link href={n.link} onClick={markRead} className={cls}>{content}</Link>
              ) : (
                <button type="button" onClick={() => run(() => markNotificationReadAction(n.id))} className={cls} disabled={!!n.read_at}>{content}</button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
