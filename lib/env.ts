/**
 * Variáveis de ambiente públicas (seguras no navegador). Chaves privadas ficam
 * em lib/env.server.ts e nunca são importadas por Client Components.
 */
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  /** Contato do controlador dos dados (LGPD), exibido em /privacidade. */
  privacyContact: process.env.NEXT_PUBLIC_PRIVACY_CONTACT ?? "",
};

export function assertSupabaseEnv() {
  if (!publicEnv.supabaseUrl || !publicEnv.supabaseAnonKey) {
    throw new Error(
      "Supabase não configurado: defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (veja .env.example).",
    );
  }
}
