import { Crown, Gavel, Globe2, PauseCircle, Sparkles } from 'lucide-react';
import type { AuctionSettings, Player, Team } from '../../types';
import { cn } from '../../utils/cn';
import { formatInr } from '../../utils/currency';
import { getCountryCode } from '../../utils/formatters';
import {
  DeccanLegendBadge,
  PointsBadge,
  RoleBadge,
} from '../common/StatusBadge';
import { TeamLogo } from '../common/TeamLogo';

interface LiveStageCardProps {
  room: AuctionSettings | null;
  player: Player | null;
  leadingTeam: Team | null;
}

export function LiveStageCard({ room, player, leadingTeam }: LiveStageCardProps) {
  if (!room || !player) {
    return (
      <div className="charcoal-surface gold-border-glow rounded-2xl p-8 sm:p-12 text-center space-y-4 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(212,175,55,0.12),transparent_65%)] pointer-events-none" />
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-center justify-center text-[#F5C451]">
          <Gavel className="w-8 h-8" />
        </div>
        <div className="space-y-1.5 relative">
          <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#D4AF37]">
            STROOM – THE AUCTION ROOM
          </p>
          <h2 className="font-display text-2xl sm:text-4xl uppercase tracking-wide text-white">
            Waiting for Next Lot on Stage
          </h2>
          <p className="text-sm text-zinc-400 max-w-lg mx-auto">
            The auctioneer will bring the next player onto the live block shortly. Watch
            franchise purses and squad slots update in real time.
          </p>
        </div>
      </div>
    );
  }

  const isSold = room.auctionStatus === 'sold';
  const isUnsold = room.auctionStatus === 'unsold';
  const isPaused = room.auctionStatus === 'paused';

  return (
    <div className="charcoal-surface gold-border-glow rounded-2xl overflow-hidden relative">
      <div
        className="absolute inset-0 pointer-events-none opacity-30"
        style={{
          background: leadingTeam
            ? `radial-gradient(circle at 85% 20%, ${leadingTeam.primaryColor}45, transparent 60%)`
            : 'radial-gradient(circle at 80% 20%, rgba(212,175,55,0.22), transparent 60%)',
        }}
      />

      <div className="relative px-5 sm:px-7 py-3.5 border-b border-white/10 bg-black/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-0.5 rounded bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#F5C451] font-mono text-xs font-bold">
            {player.setId}
          </span>
          <span className="text-xs sm:text-sm text-zinc-300 font-medium">
            {player.setName}
          </span>
          <span className="text-[11px] text-zinc-500 font-mono">
            Lot #{player.globalIndex}/400
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isSold && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-bold uppercase tracking-widest">
              <Crown className="w-3.5 h-3.5" />
              Hammer Sold
            </span>
          )}
          {isUnsold && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-300 text-xs font-bold uppercase tracking-widest">
              Hammer Unsold
            </span>
          )}
          {isPaused && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold uppercase tracking-widest">
              <PauseCircle className="w-3.5 h-3.5" />
              Auction Paused
            </span>
          )}
          {room.auctionStatus === 'live' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold uppercase tracking-widest">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-live-dot" />
              Bidding Live
            </span>
          )}
        </div>
      </div>

      <div className="relative p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs uppercase tracking-[0.2em] text-zinc-400 font-semibold">
              {player.tier} Pool
            </span>
            <span className="text-zinc-700">•</span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-300">
              <Globe2 className="w-3.5 h-3.5 text-[#D4AF37]" />
              {player.country} ({getCountryCode(player.country)})
            </span>
            {player.nationalityType === 'Overseas' && (
              <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[10px] font-bold uppercase tracking-wider">
                Overseas
              </span>
            )}
            {player.isPinnedDeccanLegend && <DeccanLegendBadge />}
          </div>

          <div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-wide text-white leading-none">
              {player.name}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <RoleBadge role={player.role} />
              <div className="inline-flex items-center gap-1.5 text-xs text-zinc-300 bg-white/5 border border-white/10 rounded-full px-3 py-1">
                <Sparkles className="w-3.5 h-3.5 text-[#F5C451]" />
                <span>STROOM Rating</span>
                <PointsBadge points={player.points} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl bg-[#0D0F14] border border-white/10 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                Base Price
              </div>
              <div className="mt-1 font-mono text-base sm:text-lg font-bold text-[#F5C451] tabular-nums">
                {player.basePriceDisplay || formatInr(player.basePriceInRupees)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0D0F14] border border-white/10 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                IPL Matches
              </div>
              <div className="mt-1 font-mono text-base sm:text-lg font-bold text-white tabular-nums">
                {player.matches}
              </div>
            </div>
            <div className="rounded-xl bg-[#0D0F14] border border-white/10 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                IPL Span
              </div>
              <div className="mt-1 font-mono text-base sm:text-lg font-bold text-zinc-200 tabular-nums">
                {player.span}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div
            className={cn(
              'rounded-2xl p-5 sm:p-6 border space-y-5 transition-all',
              isSold
                ? 'bg-emerald-950/35 border-emerald-400/50'
                : isUnsold
                  ? 'bg-rose-950/30 border-rose-500/40'
                  : 'bg-[#0B0D12]/95 border-[#D4AF37]/35'
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-[0.2em] text-zinc-400 font-semibold">
                {isSold
                  ? 'Final Winning Bid'
                  : isUnsold
                    ? 'Hammer Result'
                    : room.bidCount > 0
                      ? 'Current Highest Bid'
                      : 'Opening Base Ask'}
              </span>
              <span className="text-xs font-mono text-zinc-400">
                {room.bidCount} {room.bidCount === 1 ? 'Bid' : 'Bids'}
              </span>
            </div>

            <div className="font-mono text-4xl sm:text-5xl font-bold gold-gradient-text tabular-nums tracking-tight">
              {isUnsold ? 'UNSOLD' : formatInr(room.currentBidInRupees)}
            </div>

            {leadingTeam ? (
              <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-black/50 border border-white/10">
                <TeamLogo
                  teamId={leadingTeam.teamId}
                  src={leadingTeam.logoPath}
                  fallbackSrc={leadingTeam.fallbackLogoPath}
                  alt={leadingTeam.teamName}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] uppercase tracking-wider text-[#D4AF37] font-semibold">
                    {isSold ? 'Acquired By' : 'Leading Franchise'}
                  </div>
                  <div className="font-display text-xl uppercase tracking-wide text-white truncate">
                    {leadingTeam.teamName} ({leadingTeam.shortCode})
                  </div>
                  <div className="text-xs text-zinc-400 font-mono tabular-nums">
                    Purse Left: {formatInr(leadingTeam.remainingPurseInRupees)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-black/40 border border-dashed border-white/15 text-center text-xs text-zinc-400">
                {isUnsold
                  ? 'No franchise placed an opening bid for this lot.'
                  : 'Awaiting opening paddle raise from any of the 10 franchises.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
