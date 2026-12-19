import { useState } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import type { AuctionSet } from '../../types';

interface ReopenSetModalProps {
  setItem: AuctionSet;
  busy: boolean;
  onConfirmReopen: (reason: string) => Promise<void>;
  onClose: () => void;
}

export function ReopenSetModal({
  setItem,
  busy,
  onConfirmReopen,
  onClose,
}: ReopenSetModalProps) {
  const [reason, setReason] = useState(
    'Reopening completed set for remaining/corrected player action'
  );
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm(): Promise<void> {
    setError(null);
    try {
      await onConfirmReopen(reason);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reopen set.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-w-lg w-full charcoal-surface gold-border-glow rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 bg-black/40 flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-300">
            <RotateCcw className="w-5 h-5" />
            <h2 className="font-display text-lg uppercase tracking-wide text-white">
              Confirm Reopen Completed Set
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-4 space-y-1">
            <div className="font-mono text-xs font-bold text-[#F5C451]">
              {setItem.setId}
            </div>
            <div className="text-sm font-bold text-white">{setItem.name}</div>
          </div>

          <p className="text-zinc-400 leading-relaxed">
            Reopening <span className="text-white font-semibold">{setItem.setId}</span>{' '}
            transitions its status from <code className="text-emerald-300">completed</code>{' '}
            back to <code className="text-amber-300">active</code>, sets it as the
            current set in Firestore, and logs a <code className="text-amber-300">set_reopened</code>{' '}
            audit entry in Auction History.
          </p>

          <div className="space-y-1.5">
            <label className="block text-zinc-300 font-semibold">
              Audit Reason
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#0B0D12] border border-white/15 text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-3 text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-white/10 bg-black/40 flex justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-white/15 text-xs font-semibold text-zinc-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {busy ? 'Reopening...' : `Confirm Reopen ${setItem.setId}`}
          </button>
        </div>
      </div>
    </div>
  );
}
