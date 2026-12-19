import { Database, KeyRound, ShieldAlert } from 'lucide-react';
import { missingFirebaseKeys } from '../../firebase/config';

export function FirebaseConfigNotice({ compact = false }: { compact?: boolean }) {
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
              Cloud Firestore Connection Required
            </p>
            <h2 className="font-display text-2xl sm:text-3xl uppercase tracking-wide text-white">
              Configure Firebase Environment
            </h2>
            <p className="text-sm text-zinc-400">
              STROOM – THE AUCTION ROOM operates strictly against live{' '}
              <span className="text-zinc-200 font-medium">Firebase Auth</span>,{' '}
              <span className="text-zinc-200 font-medium">Cloud Firestore</span>, and{' '}
              <span className="text-zinc-200 font-medium">Firebase Storage</span> (no
              mock database or localStorage fallback).
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#0B0C10] border border-white/10 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <ShieldAlert className="w-4 h-4" />
            Missing Environment Keys in .env
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono text-zinc-300">
            {missingFirebaseKeys.map((envKey) => (
              <li
                key={envKey}
                className="px-3 py-1.5 rounded bg-zinc-900/90 border border-zinc-800"
              >
                {envKey}
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2 text-xs sm:text-sm text-zinc-300">
          <div className="flex items-center gap-2 font-semibold text-[#F5C451]">
            <KeyRound className="w-4 h-4" />
            Quick Setup Steps
          </div>
          <ol className="list-decimal list-inside space-y-1.5 text-zinc-400">
            <li>
              Copy <code className="text-zinc-200">.env.example</code> to{' '}
              <code className="text-zinc-200">.env</code> in the project root and paste
              your Firebase Web App keys.
            </li>
            <li>
              Deploy <code className="text-zinc-200">firestore.rules</code> and{' '}
              <code className="text-zinc-200">storage.rules</code>, and add your Admin
              document under <code className="text-zinc-200">users/&lt;uid&gt;</code>{' '}
              with <code className="text-zinc-200">role: &quot;admin&quot;</code> in
              Firestore.
            </li>
            <li>
              Restart <code className="text-zinc-200">npm run dev</code>, sign into{' '}
              <code className="text-zinc-200">/admin/login</code>, and run the 400-player
              Data Import.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
