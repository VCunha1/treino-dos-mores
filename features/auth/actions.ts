"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { friendlyError, type ActionResult } from "@/utils/errors";

const email = z.string().trim().toLowerCase().email("Informe um e-mail válido.");
const password = z.string().min(8, "A senha deve ter pelo menos 8 caracteres.").max(72);

function safeNext(next: FormDataEntryValue | null) {
  const v = typeof next === "string" ? next : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : "/inicio";
}

export async function signInAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = z.object({ email, password: z.string().min(1, "Informe a senha.") }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, error: friendlyError(error) };
  redirect(safeNext(form.get("next")));
}

export async function signUpAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = z
    .object({
      name: z.string().trim().min(2, "Informe seu nome.").max(80),
      email,
      password,
      confirm: z.string(),
    })
    .refine((d) => d.password === d.confirm, { message: "As senhas não coincidem.", path: ["confirm"] })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.name },
      emailRedirectTo: `${publicEnv.siteUrl}/auth/callback?next=/boas-vindas`,
    },
  });
  if (error) return { ok: false, error: friendlyError(error) };
  if (data.session) redirect("/boas-vindas");
  return { ok: true, message: "Conta criada! Enviamos um link de confirmação para o seu e-mail." };
}

export async function requestPasswordResetAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${publicEnv.siteUrl}/auth/callback?next=/redefinir-senha`,
  });
  // Mesma resposta exista ou não a conta (evita enumeração de e-mails)
  if (error && !/rate limit/i.test(error.message)) {
    console.error("[auth] reset password failed", error.code ?? error.status);
  }
  if (error && /rate limit/i.test(error.message)) return { ok: false, error: friendlyError(error) };
  return { ok: true, message: "Se houver uma conta com este e-mail, você receberá um link para redefinir a senha." };
}

export async function updatePasswordAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ password, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { message: "As senhas não coincidem." })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true, message: "Senha atualizada com sucesso." };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/entrar");
}
