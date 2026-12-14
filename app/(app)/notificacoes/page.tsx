import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NotificationList } from "@/features/notifications/notification-list";
import { NotificationPreferencesForm } from "@/features/notifications/preferences-form";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/services/viewer";
import { formatRelative } from "@/utils/format";

export const metadata: Metadata = { title: "Notificações" };

export default async function Page() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const [{ data: items, error }, { data: prefs }] = await Promise.all([
    supabase.from("notifications").select("id, title, body, link, read_at, created_at").eq("user_id", viewer.id).order("created_at", { ascending: false }).limit(60),
    supabase.from("notification_preferences").select("*").eq("user_id", viewer.id).single(),
  ]);
  if (error) throw new Error("Não foi possível carregar as notificações.");
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Notificações" description="Avisos sobre treinos do seu par, convites e mudanças nos planos. Nunca incluem dados de saúde ou do ciclo." />
      <Tabs defaultValue="todas" className="grid gap-4">
        <TabsList>
          <TabsTrigger value="todas">Recebidas</TabsTrigger>
          <TabsTrigger value="preferencias">Preferências</TabsTrigger>
        </TabsList>
        <TabsContent value="todas">
          <NotificationList items={(items ?? []).map((n) => ({ ...n, when: formatRelative(n.created_at) }))} />
        </TabsContent>
        <TabsContent value="preferencias">
          {prefs && <NotificationPreferencesForm userId={viewer.id} initial={prefs} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}
