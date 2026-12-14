import type { Metadata } from "next";
import { ResetRequestForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function Page() {
  return (
    <section>
      <h1 className="mb-1 font-display text-3xl font-bold uppercase tracking-wide">Recuperar senha</h1>
      <p className="mb-6 text-sm text-muted">Enviaremos um link seguro para você definir uma nova senha.</p>
      <ResetRequestForm />
    </section>
  );
}
