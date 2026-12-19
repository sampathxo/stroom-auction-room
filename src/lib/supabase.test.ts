import { describe, expect, it } from 'vitest';
import { validateSupabaseEnv } from './supabase';

function makeJwtWithRole(role: string): string {
  const encode = (obj: object) =>
    btoa(JSON.stringify(obj))
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ role })}.sig`;
}

describe('validateSupabaseEnv', () => {
  it('accepts valid HTTPS project URL and publishable key', () => {
    const res = validateSupabaseEnv({
      url: 'https://demo-project.supabase.co',
      publishableKey: 'sb_publishable_demo_12345',
    });

    expect(res.configured).toBe(true);
    expect(res.missingKeys).toEqual([]);
    expect(res.error).toBeNull();
  });

  it('reports missing or placeholder environment variables', () => {
    const res = validateSupabaseEnv({
      url: 'your_supabase_project_url',
      publishableKey: '',
    });

    expect(res.configured).toBe(false);
    expect(res.missingKeys).toEqual([
      'VITE_SUPABASE_URL',
      'VITE_SUPABASE_PUBLISHABLE_KEY',
    ]);
    expect(res.error).toMatch(/VITE_SUPABASE_URL/);
  });

  it('rejects invalid non-HTTPS URLs', () => {
    const res = validateSupabaseEnv({
      url: 'not-a-valid-url',
      publishableKey: 'sb_publishable_demo_12345',
    });

    expect(res.configured).toBe(false);
    expect(res.error).toMatch(/valid https/i);
  });

  it('rejects secret and service_role keys in frontend environment config', () => {
    const secretRes = validateSupabaseEnv({
      url: 'https://demo-project.supabase.co',
      publishableKey: 'sb_secret_forbidden_key',
    });
    expect(secretRes.configured).toBe(false);
    expect(secretRes.publishableKey).toBe('');
    expect(secretRes.error).toMatch(/secret or service_role/i);

    const serviceJwtRes = validateSupabaseEnv({
      url: 'https://demo-project.supabase.co',
      publishableKey: makeJwtWithRole('service_role'),
    });
    expect(serviceJwtRes.configured).toBe(false);
    expect(serviceJwtRes.publishableKey).toBe('');
    expect(serviceJwtRes.error).toMatch(/secret or service_role/i);
  });
});
