import { createClient, SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

function isForbiddenSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  if (key.split('.').length === 3 && key.startsWith('eyJ')) {
    try {
      const base64 = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded)) as { role?: string };
      if (payload.role === 'service_role') return true;
    } catch {
      // Ignore non-JSON payloads
    }
  }
  return false;
}

const hasPlaceholderUrl =
  !rawUrl ||
  rawUrl.includes('YOUR-PROJECT-REF') ||
  !rawUrl.startsWith('https://');

const hasPlaceholderKey =
  !rawAnonKey ||
  rawAnonKey.includes('YOUR_SUPABASE_');

const hasForbiddenKey = rawAnonKey.length > 0 && isForbiddenSecretKey(rawAnonKey);

export const isSupabaseConfigured: boolean =
  !hasPlaceholderUrl && !hasPlaceholderKey && !hasForbiddenKey;

export const supabaseConfigError: string | null = hasForbiddenKey
  ? 'Security Error: A privileged secret/service_role key was supplied to VITE_SUPABASE_ANON_KEY. Replace it immediately with the public Supabase publishable (sb_publishable_*) or anon key.'
  : isSupabaseConfigured
    ? null
    : 'Supabase environment variables (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY) are not configured. Set them in .env.local for local testing or in your GitHub Actions Environment before deploying.';

let cachedClient: SupabaseClient | null = null;

/**
 * Returns the singleton Supabase browser client.
 * Uses ONLY the public publishable/anon key; all access control is enforced by
 * Supabase Auth, PostgreSQL RLS policies, and server-side Edge Functions.
 */
export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error(
      supabaseConfigError ??
        'Supabase is not configured. Please provide VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }

  if (!cachedClient) {
    cachedClient = createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  return cachedClient;
}
