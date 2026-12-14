"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { signOutAction } from "@/features/auth/actions";
import { UpdatePasswordForm } from "@/features/auth/forms";

export function AccountSection({ email }: { email: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function deleteAccount() {
    setDeleting(true);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: confirm }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Não foi possível excluir a conta.");
      toast.success("Conta excluída.");
      router.replace("/entrar");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="grid gap-4">
      <Card className="grid gap-4">
        <div>
          <CardTitle>Conta</CardTitle>
          <CardDescription>{email}</CardDescription>
        </div>
        <UpdatePasswordForm />
        <Button variant="secondary" onClick={() => void signOutAction()}><LogOut /> Sair da conta</Button>
        <Link href="/privacidade" className="text-sm text-primary">Como tratamos seus dados (privacidade e LGPD)</Link>
      </Card>
      <Card className="border-danger/30">
        <CardTitle className="mb-1">Excluir conta</CardTitle>
        <CardDescription className="mb-4">
          Remove definitivamente seu perfil, planejamentos, histórico, conversas com o AI Coach e todos os registros do Cycle Sync.
        </CardDescription>
        <Dialog>
          <DialogTrigger asChild><Button variant="danger">Excluir minha conta</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir conta definitivamente</DialogTitle>
              <DialogDescription>Esta ação não pode ser desfeita. O vínculo do casal será desfeito.</DialogDescription>
            </DialogHeader>
            <Field label='Digite "EXCLUIR" para confirmar' htmlFor="confirm-delete">
              <Input id="confirm-delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
            </Field>
            <DialogFooter>
              <Button variant="danger" disabled={confirm !== "EXCLUIR"} loading={deleting} onClick={deleteAccount}>Excluir para sempre</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Card>
    </div>
  );
}
