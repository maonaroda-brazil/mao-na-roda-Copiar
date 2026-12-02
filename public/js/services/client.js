// Única porta de entrada para o Supabase. Usa SOMENTE a chave pública (anon):
// a segurança está nas regras do banco (RLS), não no segredo da chave.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cfg = window.MNR_CONFIG || {};
export const configured = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
export const sb = configured
  ? createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

// Lança o erro do Supabase (se houver) e devolve os dados.
export function ok({ data, error }) { if (error) throw error; return data; }
