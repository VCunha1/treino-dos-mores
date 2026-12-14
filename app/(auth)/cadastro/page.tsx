import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Criar conta" };

export default function Page() {
  return (
    <section>
      <h1 className="mb-1 font-display text-3xl font-bold uppercase tracking-wide">Criar conta</h1>
      <p className="mb-6 text-sm text-muted">Cada pessoa tem sua própria conta. Depois vocês se vinculam por convite.</p>
      <SignUpForm />
      <p className="mt-4 text-center text-xs text-subtle">
        Ao criar a conta, você declara ter lido <Link href="/privacidade" className="text-primary underline-offset-4 hover:underline">como tratamos seus dados</Link>.
      </p>
    </section>
  );
}
