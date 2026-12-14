"use client";
import Link from "next/link";
import { LogOut, Settings, Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { signOutAction } from "@/features/auth/actions";

export function UserMenu({ name, avatarUrl, email }: { name: string; avatarUrl: string | null; email: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Menu da conta">
        <Avatar name={name} url={avatarUrl} size={38} />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <div className="px-3 py-2">
          <p className="truncate text-sm font-semibold">{name || "Sem nome"}</p>
          <p className="truncate text-xs text-subtle">{email}</p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link href="/configuracoes"><Settings /> Configurações</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/casal"><Users /> Casal</Link></DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOutAction()}><LogOut /> Sair</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
