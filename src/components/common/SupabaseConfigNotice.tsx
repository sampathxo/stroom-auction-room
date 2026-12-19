import { Database, KeyRound, ShieldAlert } from 'lucide-react';
import { missingSupabaseKeys, supabaseConfigError } from '../../lib/supabase';

export function SupabaseConfigNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={
        compact
          ? 'charcoal-surface gold-border-glow rounded-xl p-6 space-y-4'
          : 'min-h-[70vh] flex items-center justify-center p-4 sm:p-8'
      }
    >
      <div className="max-w-2xl w-full charcoal-surface gold-border-glow rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 shrink-0 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#F5C451]">
            <Database className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
              Supabase Connection Required
            </p>
            <h2 className="font-display text-2xl sm:text-3xl uppercase tracking-wide text-white">
              Configure Supabase Environment
            </h2>
            <p className="text-sm text-zinc-400">
              STROOM – THE AUCTION ROOM operates strictly against live{' '}
              <span className="text-zinc-200 font-medium">Supabase Auth</span>,{' '}
              <span className="text-zinc-200 font-medium">PostgreSQL</span>, and{' '}
              <span className="text-zinc-200 font-medium">Supabase Realtime</span> (no
              mock database or localStorage fallback).
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#0B0C10] border border-white/10 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <ShieldAlert className="w-4 h-4" />
            {missingSupabaseKeys.length > 0
              ? 'Missing Environment Keys in .env.local'
              : 'Supabase Configuration Issue'}
          </div>
          {missingSupabaseKeys.length > 0 ? (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono text-zinc-300">
              {missingSupabaseKeys.map((envKey) => (
                <li
                  key={envKey}
                  className="px-3 py-1.5 rounded bg-zinc-900/90 border border-zinc-800"
                >
                  {envKey}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs font-mono text-zinc-300">
              {supabaseConfigError}
            </p>
          )}
        </div>

        <div className="space-y-2 text-xs sm:text-sm text-zinc-300">
          <div className="flex items-center gap-2 font-semibold text-[#F5C451]">
            <KeyRound className="w-4 h-4" />
            Quick Setup Steps
          </div>
          <ol className="list-decimal list-inside space-y-1.5 text-zinc-400">
            <li>
              Add <code className="text-zinc-200">VITE_SUPABASE_URL</code> and{' '}
              <code className="text-zinc-200">VITE_SUPABASE_PUBLISHABLE_KEY</code> to{' '}
              <code className="text-zinc-200">.env.local</code>.
            </li>
            <li>
              Run the SQL migrations in <code className="text-zinc-200">supabase/migrations/</code>{' '}
              and <code className="text-zinc-200">supabase/seed.sql</code>, and set{' '}
              <code className="text-zinc-200">role = &apos;admin&apos;</code> in{' '}
              <code className="text-zinc-200">public.users</code>.
            </li>
            <li>
              Restart <code className="text-zinc-200">npm run dev</code> and sign into{' '}
              <code className="text-zinc-200">/admin/login</code>.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
