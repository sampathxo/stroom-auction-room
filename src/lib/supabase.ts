import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/supabase';

export interface SupabaseEnvInput {
  url?: string;
  publishableKey?: string;
}

export interface SupabaseValidationResult {
  configured: boolean;
  url: string;
  publishableKey: string;
  missingKeys: string[];
  error: string | null;
}

const PLACEHOLDER_PREFIX = 'your_';

function isPlaceholder(value: string): boolean {
  return !value || value.toLowerCase().startsWith(PLACEHOLDER_PREFIX);
}

function isValidSupabaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') {
      return Boolean(parsed.hostname);
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function decodeJwtPayloadRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const json = atob(padded);
    const payload = JSON.parse(json) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

function isForbiddenSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) {
    return true;
  }
  return decodeJwtPayloadRole(key) === 'service_role';
}

/**
 * Validates Supabase frontend environment variables without exposing secret keys.
 */
export function validateSupabaseEnv(
  env: SupabaseEnvInput
): SupabaseValidationResult {
  const url = env.url?.trim() ?? '';
  const publishableKey = env.publishableKey?.trim() ?? '';
  const missingKeys: string[] = [];

  if (isPlaceholder(url)) {
    missingKeys.push('VITE_SUPABASE_URL');
  }
  if (isPlaceholder(publishableKey)) {
    missingKeys.push('VITE_SUPABASE_PUBLISHABLE_KEY');
  }

  if (missingKeys.length > 0) {
    return {
      configured: false,
      url,
      publishableKey,
      missingKeys,
      error: `Missing Supabase environment variables: ${missingKeys.join(', ')}.`,
    };
  }

  if (!isValidSupabaseUrl(url)) {
    return {
      configured: false,
      url,
      publishableKey,
      missingKeys: [],
      error: 'VITE_SUPABASE_URL must be a valid https:// Supabase project URL.',
    };
  }

  if (isForbiddenSecretKey(publishableKey)) {
    return {
      configured: false,
      url,
      publishableKey: '',
      missingKeys: [],
      error:
        'Security violation: Supabase secret or service_role keys must never be used in frontend VITE_SUPABASE_PUBLISHABLE_KEY.',
    };
  }

  return {
    configured: true,
    url,
    publishableKey,
    missingKeys: [],
    error: null,
  };
}

const envValidation = validateSupabaseEnv({
  url: import.meta.env.VITE_SUPABASE_URL,
  publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
});

export const missingSupabaseKeys: readonly string[] = envValidation.missingKeys;
export const supabaseConfigError: string | null = envValidation.error;
export const isSupabaseConfigured: boolean = envValidation.configured;

export const supabase: SupabaseClient<Database> | null = envValidation.configured
  ? createClient<Database>(envValidation.url, envValidation.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Returns the initialized Supabase client or throws a clear configuration error.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error(
      supabaseConfigError ?? 'Supabase client is not configured.'
    );
  }
  return supabase;
}

let realtimeChannelSeq = 0;

/**
 * Generates a unique channel topic per hook subscription so concurrent hook
 * consumers and React StrictMode double-mounts never collide on `.on()` after `.subscribe()`.
 */
export function nextRealtimeChannelName(prefix: string): string {
  realtimeChannelSeq += 1;
  return `${prefix}-${realtimeChannelSeq}`;
}
