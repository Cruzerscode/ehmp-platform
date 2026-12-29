import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnvConfig {
  url: string;
  anonKey: string;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSupabaseEnvConfig(): SupabaseEnvConfig | null {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';
  if (!url || !anonKey || !isValidHttpUrl(url)) {
    return null;
  }
  return {
    url: url.replace(/\/+$/, ''),
    anonKey,
  };
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseEnvConfig();
  if (!cfg) return null;

  const signature = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedKey === signature) {
    return cachedClient;
  }

  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        'x-application-name': 'ehmp-platform',
      },
    },
  });
  cachedKey = signature;
  return cachedClient;
}

export const supabase: SupabaseClient | null = getSupabaseClient();

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseEnvConfig());
}
