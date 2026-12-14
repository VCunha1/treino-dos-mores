import { Suspense } from "react";
import { BottomNav, BottomNavView, SideNav, SideNavView } from "@/components/layout/app-nav";
import { AppHeader, HeaderShell } from "@/components/layout/app-header";
import { Skeleton } from "@/components/ui/skeleton";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh">
      <Suspense fallback={<SideNavView pathname="" />}>
        <SideNav />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <HeaderShell>
          <Suspense fallback={<Skeleton className="h-10 w-24 rounded-full" />}>
            <AppHeader />
          </Suspense>
        </HeaderShell>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-32 pt-5 sm:px-6 lg:pb-12">{children}</main>
      </div>
      <Suspense fallback={<BottomNavView pathname="" />}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
