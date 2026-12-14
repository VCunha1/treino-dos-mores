import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ProfileForm } from "@/features/profile/profile-form";
import { getProfileFormData } from "@/services/profile";

export const metadata: Metadata = { title: "Configuração inicial" };

export default async function Page() {
  const data = await getProfileFormData();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        eyebrow="Bem-vindo(a)"
        title="Seu perfil"
        description="Conte um pouco sobre você para personalizar seus treinos. Você pode alterar tudo depois."
      />
      <ProfileForm data={data} mode="onboarding" />
    </div>
  );
}
