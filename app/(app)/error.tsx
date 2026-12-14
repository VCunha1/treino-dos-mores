"use client";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const notConfigured = error.message?.includes("Supabase não configurado");
  return (
    <ErrorState
      title={notConfigured ? "Supabase não configurado" : "Não foi possível carregar esta página"}
      description={notConfigured ? error.message : "Verifique sua conexão e tente novamente."}
      action={<Button onClick={reset}>Tentar novamente</Button>}
    />
  );
}
