import { BrandLockup, SLOGAN } from "@/components/layout/brand";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[48rem] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative w-full max-w-sm animate-slide-up">
        <BrandLockup className="mb-2 justify-center" />
        <p className="mb-8 text-center text-xs font-semibold uppercase tracking-[0.2em] text-muted">{SLOGAN}</p>
        {children}
      </div>
    </main>
  );
}
