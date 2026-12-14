import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-display text-6xl font-bold text-primary">404</p>
      <p className="text-muted">Página não encontrada ou sem permissão de acesso.</p>
      <Button asChild><Link href="/inicio">Voltar ao início</Link></Button>
    </main>
  );
}
