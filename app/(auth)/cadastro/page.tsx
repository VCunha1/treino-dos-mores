import type { Metadata } from "next";
import { SignUpForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Criar conta" };

export default function Page() {
  return (
    <section>
      <h1 className="mb-1 font-display text-3xl font-bold uppercase tracking-wide">Criar conta</h1>
      <p className="mb-6 text-sm text-muted">Cada pessoa tem sua própria conta. Depois vocês se vinculam por convite.</p>
      <SignUpForm />
    </section>
  );
}
