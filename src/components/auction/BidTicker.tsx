import { History } from 'lucide-react';
import type { AuctionHistoryRecord } from '../../types';
import { cn } from '../../utils/cn';
import { formatInr } from '../../utils/currency';

export function BidTicker({ bids }: { bids: AuctionHistoryRecord[] }) {
  return (
    <div className="charcoal-surface rounded-2xl p-5 flex flex-col h-full">
      <div className="flex items-center justify-between pb-3.5 border-b border-white/10">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#F5C451]" />
          <h3 className="font-display text-base uppercase tracking-wider text-white">
            Live Auction History
          </h3>
        </div>
        <span className="text-[11px] font-mono text-zinc-500">Real-Time</span>
      </div>

      {bids.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-10 text-xs text-zinc-500 text-center">
          No auction events recorded yet. Updates will stream here automatically.
        </div>
      ) : (
        <ul className="mt-3 space-y-2 max-h-[380px] overflow-y-auto pr-1">
          {bids.map((bid) => {
            const isSold = bid.type === 'hammer_sold';
            const isUnsold = bid.type === 'hammer_unsold';
            const isUndo = bid.type === 'undo';

            return (
              <li
                key={bid.id}
                className={cn(
                  'rounded-xl px-3.5 py-2.5 border text-xs flex items-center justify-between gap-3',
                  isSold
                    ? 'bg-emerald-500/10 border-emerald-500/35'
                    : isUnsold
                      ? 'bg-rose-500/10 border-rose-500/30'
                      : isUndo
                        ? 'bg-zinc-900/60 border-zinc-800 opacity-60'
                        : 'bg-[#0D0F14] border-white/10'
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {bid.teamCode ? (
                      <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 text-[#F5C451] font-mono font-bold text-[10px]">
                        {bid.teamCode}
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 font-mono font-bold text-[10px]">
                        {bid.setId}
                      </span>
                    )}
                    <span className="font-medium text-zinc-200 truncate">
                      {bid.playerName}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-500 mt-0.5 uppercase tracking-wider">
                    {bid.type.replace('_', ' ')} • {bid.setId}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono font-bold text-white tabular-nums">
                    {isUnsold
                      ? 'UNSOLD'
                      : bid.amountInRupees > 0
                        ? formatInr(bid.amountInRupees)
                        : '—'}
                  </div>
                  <div className="text-[10px] text-zinc-500 font-mono">
                    {new Date(bid.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
