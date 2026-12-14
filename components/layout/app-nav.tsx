"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { BrandLockup } from "./brand";
import { primaryNav, secondaryNav } from "./nav-items";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BottomNav() {
  return <BottomNavView pathname={usePathname()} />;
}

export function BottomNavView({ pathname }: { pathname: string }) {
  const moreActive = secondaryNav.some((i) => isActive(pathname, i.href)) || pathname === "/mais";
  return (
    <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/90 pb-safe pt-1.5 backdrop-blur-xl lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {primaryNav.map((item) => {
          const active = item.href === "/mais" ? moreActive : isActive(pathname, item.href);
          const Icon = item.icon;
          if ("highlight" in item && item.highlight) {
            return (
              <li key={item.href} className="flex justify-center">
                <Link
                  href={item.href}
                  className="-mt-5 flex size-14 flex-col items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_24px_-6px_rgba(229,174,54,0.7)] transition-transform active:scale-95"
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className="size-6" />
                </Link>
              </li>
            );
          }
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn("flex flex-col items-center gap-1 py-1.5 text-[0.7rem] font-semibold transition-colors", active ? "text-primary" : "text-subtle")}
              >
                <Icon className="size-[1.35rem]" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SideNav() {
  return <SideNavView pathname={usePathname()} />;
}

export function SideNavView({ pathname }: { pathname: string }) {
  const items = [...primaryNav.filter((i) => i.href !== "/mais"), ...secondaryNav];
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border/60 bg-surface/50 px-4 py-6 lg:flex">
      <Link href="/inicio" className="mb-8 px-2"><BrandLockup /></Link>
      <nav aria-label="Navegação" className="flex-1 overflow-y-auto">
        <ul className="grid gap-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-sm font-medium transition-colors",
                    active ? "bg-primary/12 text-primary" : "text-muted hover:bg-card hover:text-foreground",
                  )}
                >
                  <Icon className="size-[1.1rem]" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
