import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NotificationPreferencesForm } from "@/features/notifications/preferences-form";
import { ProfileForm } from "@/features/profile/profile-form";
import { AccountSection } from "@/features/settings/account-section";
import { createClient } from "@/lib/supabase/server";
import { getProfileFormData } from "@/services/profile";
import { getViewer } from "@/services/viewer";

export const metadata: Metadata = { title: "Configurações" };

export default async function Page() {
  const [viewer, profile] = await Promise.all([getViewer(), getProfileFormData()]);
  const supabase = await createClient();
  const { data: prefs } = await supabase.from("notification_preferences").select("*").eq("user_id", viewer.id).single();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Configurações" />
      <Tabs defaultValue="perfil" className="grid gap-4">
        <TabsList>
          <TabsTrigger value="perfil">Perfil</TabsTrigger>
          <TabsTrigger value="notificacoes">Notificações</TabsTrigger>
          <TabsTrigger value="conta">Conta</TabsTrigger>
        </TabsList>
        <TabsContent value="perfil"><ProfileForm data={profile} mode="settings" /></TabsContent>
        <TabsContent value="notificacoes">
          {prefs && <NotificationPreferencesForm userId={viewer.id} initial={prefs} />}
        </TabsContent>
        <TabsContent value="conta"><AccountSection email={viewer.email} /></TabsContent>
      </Tabs>
    </div>
  );
}
