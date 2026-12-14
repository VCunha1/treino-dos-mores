import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Entrar" };

async function Form({ searchParams }: { searchParams: PageProps<"/entrar">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const error = sp.erro === "link" ? "O link é inválido ou expirou. Solicite um novo." : null;
  return (
    <>
      {error && <p className="mb-4 rounded-[var(--radius-md)] border border-warning/30 bg-warning/10 p-3 text-sm text-warning">{error}</p>}
      <SignInForm next={next} />
    </>
  );
}

export default function Page(props: PageProps<"/entrar">) {
  return (
    <section>
      <h1 className="mb-6 font-display text-3xl font-bold uppercase tracking-wide">Entrar</h1>
      <Suspense>
        <Form searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
