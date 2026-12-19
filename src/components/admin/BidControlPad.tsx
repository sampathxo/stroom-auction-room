import { useState } from 'react';
import {
  Ban,
  Check,
  Gavel,
  Pause,
  Play,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import type { AuctionSettings, Player } from '../../types';
import { cn } from '../../utils/cn';
import {
  formatInr,
  formatShortInr,
  getStandardIncrementRupees,
  QUICK_INCREMENT_OPTIONS_RUPEES,
} from '../../utils/currency';

interface BidControlPadProps {
  room: AuctionSettings | null;
  player: Player | null;
  selectedIncrementRupees: number;
  onSelectIncrement: (rupees: number) => void;
  customBidLakhs: string;
  onCustomBidChange: (val: string) => void;
  busy: boolean;
  onUndoBid: () => Promise<void>;
  onHammerSold: () => Promise<void>;
  onHammerUnsold: () => Promise<void>;
  onTogglePause: () => Promise<void>;
  onClearStage: () => Promise<void>;
}

export function BidControlPad({
  room,
  player,
  selectedIncrementRupees,
  onSelectIncrement,
  customBidLakhs,
  onCustomBidChange,
  busy,
  onUndoBid,
  onHammerSold,
  onHammerUnsold,
  onTogglePause,
  onClearStage,
}: BidControlPadProps) {
  const [confirmAction, setConfirmAction] = useState<'sold' | 'unsold' | null>(null);

  const isLive = room?.auctionStatus === 'live';
  const isPaused = room?.auctionStatus === 'paused';
  const canHammer = (isLive || isPaused) && Boolean(player);
  const hasLeadingTeam = Boolean(room?.currentLeadingTeamId);
  const recommendedIncrement = getStandardIncrementRupees(
    room?.currentBidInRupees ?? 0
  );

  return (
    <div className="charcoal-surface gold-border-glow rounded-2xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div>
          <h3 className="font-display text-lg uppercase tracking-wider text-white">
            Auctioneer Hammer & Increment Pad
          </h3>
          <p className="text-xs text-zinc-400">
            Standard next increment:{' '}
            <span className="text-[#F5C451] font-mono">
              +{formatInr(recommendedIncrement)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(isLive || isPaused) && (
            <button
              type="button"
              disabled={busy}
              onClick={onTogglePause}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 disabled:opacity-50 cursor-pointer"
            >
              {isPaused ? (
                <>
                  <Play className="w-3.5 h-3.5" /> Resume
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" /> Pause
                </>
              )}
            </button>
          )}

          {room?.currentPlayerId && (
            <button
              type="button"
              disabled={busy}
              onClick={onClearStage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-[#0D0F14] text-zinc-300 text-xs font-medium hover:bg-white/5 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Clear Stage
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
          Paddle Bid Increment (Applied when clicking a franchise below)
        </div>
        <div className="flex flex-wrap gap-2">
          {QUICK_INCREMENT_OPTIONS_RUPEES.map((inc) => (
            <button
              key={inc}
              type="button"
              onClick={() => {
                onSelectIncrement(inc);
                onCustomBidChange('');
              }}
              className={cn(
                'px-3 py-1.5 rounded-lg font-mono text-xs font-bold border transition cursor-pointer',
                selectedIncrementRupees === inc && customBidLakhs === ''
                  ? 'bg-[#D4AF37] text-[#090A0D] border-[#F5C451]'
                  : 'bg-[#0B0D12] text-zinc-300 border-white/10 hover:border-[#D4AF37]/50'
              )}
            >
              +{formatShortInr(inc)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs text-zinc-400 font-medium">
          Custom Bid Override (Lakhs):
        </label>
        <input
          type="number"
          min={30}
          step={5}
          value={customBidLakhs}
          onChange={(e) => onCustomBidChange(e.target.value)}
          placeholder="e.g. 450 = ₹4.50 Cr"
          className="w-48 px-3 py-1.5 rounded-lg bg-[#0B0D12] border border-white/10 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
        />
        {customBidLakhs !== '' && Number(customBidLakhs) > 0 && (
          <span className="text-xs font-mono text-[#F5C451]">
            Override = {formatInr(Number(customBidLakhs) * 100_000)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
        <button
          type="button"
          disabled={busy || !isLive || (room?.bidCount ?? 0) <= 0}
          onClick={onUndoBid}
          className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-white/15 bg-[#0D0F14] text-zinc-200 text-sm font-semibold hover:bg-white/5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <Undo2 className="w-4 h-4" />
          Undo Last Bid
        </button>

        {confirmAction === 'sold' ? (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setConfirmAction(null);
                await onHammerSold();
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl bg-emerald-500 text-[#090A0D] text-sm font-bold hover:brightness-110 cursor-pointer"
            >
              <Check className="w-4 h-4" /> Confirm SOLD
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="px-3 py-3 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy || !canHammer || !hasLeadingTeam}
            onClick={() => setConfirmAction('sold')}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 text-[#090A0D] text-sm font-bold uppercase tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <Gavel className="w-4 h-4" />
            Hammer SOLD
          </button>
        )}

        {confirmAction === 'unsold' ? (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setConfirmAction(null);
                await onHammerUnsold();
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl bg-rose-500 text-white text-sm font-bold hover:brightness-110 cursor-pointer"
            >
              Confirm UNSOLD
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="px-3 py-3 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy || !canHammer}
            onClick={() => setConfirmAction('unsold')}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-sm font-bold uppercase tracking-wider hover:bg-rose-500/25 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <Ban className="w-4 h-4" />
            Mark UNSOLD
          </button>
        )}
      </div>
    </div>
  );
}
