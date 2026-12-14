"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Notice } from "@/components/ui/states";
import type { ActionResult } from "@/utils/errors";
import {
  requestPasswordResetAction,
  signInAction,
  signUpAction,
  updatePasswordAction,
} from "./actions";

function Feedback({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  if (!state.ok) return <Notice tone="warning">{state.error}</Notice>;
  return state.message ? <Notice tone="success">{state.message}</Notice> : null;
}

export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signInAction, null);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="E-mail" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required inputMode="email" />
      </Field>
      <Field label="Senha" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Feedback state={state} />
      <Button type="submit" size="lg" loading={pending}>Entrar</Button>
      <div className="flex justify-between text-sm">
        <Link href="/recuperar-senha" className="text-muted hover:text-foreground">Esqueci minha senha</Link>
        <Link href="/cadastro" className="font-semibold text-primary">Criar conta</Link>
      </div>
    </form>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUpAction, null);
  if (state?.ok) {
    return (
      <div className="grid gap-4">
        <Feedback state={state} />
        <Button asChild variant="secondary"><Link href="/entrar">Ir para o login</Link></Button>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4">
      <Field label="Nome" htmlFor="name">
        <Input id="name" name="name" autoComplete="given-name" required maxLength={80} />
      </Field>
      <Field label="E-mail" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required inputMode="email" />
      </Field>
      <Field label="Senha" htmlFor="password" hint="Mínimo de 8 caracteres.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Field label="Confirmar senha" htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Feedback state={state} />
      <Button type="submit" size="lg" loading={pending}>Criar conta</Button>
      <p className="text-center text-sm text-muted">
        Já tem conta? <Link href="/entrar" className="font-semibold text-primary">Entrar</Link>
      </p>
    </form>
  );
}

export function ResetRequestForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, null);
  return (
    <form action={action} className="grid gap-4">
      <Field label="E-mail da conta" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Feedback state={state} />
      <Button type="submit" size="lg" loading={pending}>Enviar link</Button>
      <Link href="/entrar" className="text-center text-sm text-muted hover:text-foreground">Voltar ao login</Link>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePasswordAction, null);
  return (
    <form action={action} className="grid gap-4">
      <Field label="Nova senha" htmlFor="password" hint="Mínimo de 8 caracteres.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Field label="Confirmar nova senha" htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Feedback state={state} />
      <Button type="submit" size="lg" loading={pending}>Salvar nova senha</Button>
      {state?.ok && <Button asChild variant="secondary"><Link href="/inicio">Ir para o início</Link></Button>}
    </form>
  );
}
