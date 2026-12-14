"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { acceptInvitationAction } from "./actions";

export function AcceptInviteButton({ code }: { code: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-2">
      <Button
        size="lg"
        loading={pending}
        onClick={() =>
          start(async () => {
            const res = await acceptInvitationAction(code);
            if (!res.ok) return void toast.error(res.error);
            toast.success("Vínculo criado!");
            router.push("/casal");
          })
        }
      >
        Aceitar convite
      </Button>
      <Button variant="ghost" onClick={() => router.push("/inicio")}>Agora não</Button>
    </div>
  );
}
