"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { getBrowserClient } from "@/lib/supabase/client";

/** Disparado por quem altera notificações nesta aba (marcar como lida, limpar). */
export const NOTIFICATIONS_CHANGED = "tdm:notifications-changed";

/** Contador de não lidas com atualização em tempo real. */
export function NotificationBell({ userId, initialUnread }: { userId: string; initialUnread: number }) {
  const [unread, setUnread] = useState(initialUnread);
  // Acompanha a contagem do servidor quando o layout é re-renderizado
  const [seenInitial, setSeenInitial] = useState(initialUnread);
  if (seenInitial !== initialUnread) {
    setSeenInitial(initialUnread);
    setUnread(initialUnread);
  }

  useEffect(() => {
    const supabase = getBrowserClient();
    const refresh = async () => {
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .is("read_at", null);
      setUnread(count ?? 0);
    };
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const n = payload.new as { title: string; body: string | null; link: string | null };
            toast(n.title, { description: n.body ?? undefined });
          }
          void refresh();
        },
      )
      .subscribe();
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener(NOTIFICATIONS_CHANGED, onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(NOTIFICATIONS_CHANGED, onFocus);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  return (
    <Link
      href="/notificacoes"
      className="relative inline-flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-card hover:text-foreground"
      aria-label={unread > 0 ? `Notificações, ${unread} não lidas` : "Notificações"}
    >
      <Bell className="size-5" />
      {unread > 0 && (
        <span className="absolute right-1.5 top-1.5 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[0.65rem] font-bold text-primary-foreground">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
