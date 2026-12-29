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

function normalizeSupabaseUrl(raw: string): string | null {
  if (!isValidHttpUrl(raw)) return null;
  try {
    const parsed = new URL(raw);
    const cleanedPath = parsed.pathname
      .replace(/\/+(rest|auth|storage|functions|realtime|graphql)\/v\d+\/?.*$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.origin}${cleanedPath}`;
  } catch {
    return null;
  }
}

export function getSupabaseEnvConfig(): SupabaseEnvConfig | null {
  const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';
  const url = rawUrl ? normalizeSupabaseUrl(rawUrl) : null;
  if (!url || !anonKey) {
    return null;
  }
  return {
    url,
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
