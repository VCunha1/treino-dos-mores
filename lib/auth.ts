import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Data Access Layer de autenticação. Sempre valida o token no servidor do
 * Supabase (getUser), nunca confia apenas no cookie. Memoizado por requisição
 * para não repetir a validação quando vários componentes a usam.
 */
export const getSessionUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
});

export async function requireUser() {
  const { supabase, user } = await getSessionUser();
  if (!user) redirect("/entrar");
  return { supabase, user };
}
