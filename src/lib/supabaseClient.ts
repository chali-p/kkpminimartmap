import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Public Supabase project configuration for "kkpminimart".
// Can be overridden via VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY env vars.
const DEFAULT_SUPABASE_URL = 'https://uutqwyeaarenuhdjngkc.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_Q-nMrcsMIm6q2dY8j1JTGA_zHmZgHRn';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};

export const SUPABASE_URL = (env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim();
const SUPABASE_KEY = (
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  env.VITE_SUPABASE_ANON_KEY ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY
).trim();

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return cachedClient;
}
