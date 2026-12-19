import { useState } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import type { Player } from '../../types';
import { formatInr } from '../../utils/currency';

interface ReverseSaleModalProps {
  player: Player;
  busy: boolean;
  onConfirmReverse: (reason: string) => Promise<void>;
  onClose: () => void;
}

export function ReverseSaleModal({
  player,
  busy,
  onConfirmReverse,
  onClose,
}: ReverseSaleModalProps) {
  const [reason, setReason] = useState('Incorrect team or price assignment');
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm(): Promise<void> {
    setError(null);
    try {
      await onConfirmReverse(reason);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to reverse player sale.'
      );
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
              Admin Correction: Reverse Sale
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
            <div className="text-sm font-bold text-white">{player.name}</div>
            <div className="text-zinc-400 font-mono">
              Currently SOLD to{' '}
              <span className="text-[#F5C451] font-bold">
                {player.soldTeamCode}
              </span>{' '}
              for{' '}
              <span className="text-emerald-300 font-bold">
                {formatInr(player.soldPriceInRupees ?? 0)}
              </span>
            </div>
          </div>

          <p className="text-zinc-400 leading-relaxed">
            This atomic transaction restores{' '}
            <span className="text-white font-semibold">
              {formatInr(player.soldPriceInRupees ?? 0)}
            </span>{' '}
            to <span className="text-white font-semibold">{player.soldTeamCode}</span>,
            decrements their squad count, returns {player.name} to Available status,
            and appends permanent audit entries in <code className="text-amber-300">auctionHistory</code>{' '}
            and <code className="text-amber-300">auditLogs</code>.
          </p>

          <div className="space-y-1.5">
            <label className="block text-zinc-300 font-semibold">
              Correction Reason (Recorded in Audit History)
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
            {busy ? 'Reversing Sale...' : 'Confirm Sale Reversal'}
          </button>
        </div>
      </div>
    </div>
  );
}
