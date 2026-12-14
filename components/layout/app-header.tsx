import Link from "next/link";
import { BrandMark } from "./brand";
import { NotificationBell } from "./notification-bell";
import { UserMenu } from "./user-menu";
import { getViewer } from "@/services/viewer";
import { createClient } from "@/lib/supabase/server";

export async function AppHeader() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", viewer.id)
    .is("read_at", null);
  return (
    <div className="flex items-center gap-1">
      <NotificationBell userId={viewer.id} initialUnread={count ?? 0} />
      <UserMenu name={viewer.displayName} avatarUrl={viewer.avatarUrl} email={viewer.email} />
    </div>
  );
}

export function HeaderShell({ children }: { children: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/50 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link href="/inicio" className="flex items-center gap-2 lg:invisible" aria-label="Início">
          <BrandMark className="size-8" />
          <span className="font-display text-lg font-bold uppercase tracking-[0.08em]">
            Treino <span className="text-primary">dos Mores</span>
          </span>
        </Link>
        {children}
      </div>
    </header>
  );
}
