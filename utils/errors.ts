/** Converte erros do Supabase/Postgres em mensagens claras, sem detalhes internos. */
export function friendlyError(error: unknown, fallback = "Não foi possível concluir a operação. Tente novamente."): string {
  if (!error) return fallback;
  const e = error as { message?: string; code?: string; status?: number };
  const msg = e.message ?? "";
  // Mensagens de RPC próprias (P0001/P0002/42501 com texto em português)
  if ((e.code === "P0001" || e.code === "P0002") && msg) return msg;
  if (e.code === "42501") {
    return /[áéíóúãçõ]/i.test(msg) && !msg.includes("row-level security") ? msg : "Você não tem permissão para esta ação.";
  }
  if (e.code === "23505") return "Este registro já existe.";
  if (e.code === "23514" || e.code === "22023" || e.code === "22P02") return "Dados inválidos. Revise os campos e tente novamente.";
  if (/Invalid login credentials/i.test(msg)) return "E-mail ou senha incorretos.";
  if (/Email not confirmed/i.test(msg)) return "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.";
  if (/User already registered/i.test(msg)) return "Já existe uma conta com este e-mail.";
  if (/Password should be/i.test(msg)) return "A senha não atende aos requisitos mínimos.";
  if (/rate limit/i.test(msg)) return "Muitas tentativas. Aguarde alguns minutos.";
  if (/Failed to fetch|NetworkError|fetch failed/i.test(msg)) return "Sem conexão. Verifique sua internet.";
  return fallback;
}

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };
