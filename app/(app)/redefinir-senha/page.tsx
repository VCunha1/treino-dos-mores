import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { UpdatePasswordForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Nova senha" };

export default function Page() {
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Nova senha" description="Defina uma nova senha para sua conta." />
      <Card><UpdatePasswordForm /></Card>
    </div>
  );
}
