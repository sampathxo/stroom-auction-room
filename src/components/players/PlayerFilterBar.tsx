import { Search, Star, X } from 'lucide-react';
import type { AuctionSet } from '../../types';
import { cn } from '../../utils/cn';
import {
  CATALOGUE_COUNTRIES,
  INITIAL_PLAYER_FILTERS,
  type PlayerFilters,
} from './playerFilters';

interface PlayerFilterBarProps {
  filters: PlayerFilters;
  sets: AuctionSet[];
  onChange: (next: PlayerFilters) => void;
  totalMatched: number;
  totalPool: number;
}

export function PlayerFilterBar({
  filters,
  sets,
  onChange,
  totalMatched,
  totalPool,
}: PlayerFilterBarProps) {
  const update = (patch: Partial<PlayerFilters>) =>
    onChange({ ...filters, ...patch });

  const hasActiveFilters =
    filters.search !== '' ||
    filters.setCode !== 'ALL' ||
    filters.role !== 'ALL' ||
    filters.country !== 'ALL' ||
    filters.origin !== 'ALL' ||
    filters.status !== 'ALL' ||
    filters.minPoints > 0 ||
    filters.deccanOnly;

  return (
    <div className="charcoal-surface rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        {/* Search */}
        <div className="lg:col-span-3 relative">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => update({ search: e.target.value })}
            placeholder="Search player name or set..."
            className="w-full pl-10 pr-3 py-2 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]"
          />
        </div>

        {/* Set filter */}
        <div className="lg:col-span-3">
          <select
            value={filters.setCode}
            onChange={(e) => update({ setCode: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
          >
            <option value="ALL">All 26 Auction Sets</option>
            {sets.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Role filter */}
        <div className="lg:col-span-2">
          <select
            value={filters.role}
            onChange={(e) =>
              update({ role: e.target.value as PlayerFilters['role'] })
            }
            className="w-full px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
          >
            <option value="ALL">All Roles</option>
            <option value="Batsman">Batsman</option>
            <option value="Bowler">Bowler</option>
            <option value="All-Rounder">All-Rounder</option>
            <option value="Wicketkeeper">Wicketkeeper</option>
          </select>
        </div>

        {/* Country filter */}
        <div className="lg:col-span-2">
          <select
            value={filters.country}
            onChange={(e) => update({ country: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
          >
            <option value="ALL">All Countries</option>
            {CATALOGUE_COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Status filter */}
        <div className="lg:col-span-2">
          <select
            value={filters.status}
            onChange={(e) =>
              update({ status: e.target.value as PlayerFilters['status'] })
            }
            className="w-full px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
          >
            <option value="ALL">All Statuses</option>
            <option value="available">Available</option>
            <option value="live">On Stage (Live)</option>
            <option value="sold">Sold</option>
            <option value="unsold">Unsold</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
        </div>
      </div>

      {/* Secondary Row: Origin, Points, Deccan Legends, Count */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'IND', 'OS'] as const).map((origin) => (
            <button
              key={origin}
              type="button"
              onClick={() => update({ origin })}
              className={cn(
                'px-3 py-1 rounded-lg text-xs font-medium border transition cursor-pointer',
                filters.origin === origin
                  ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#F5C451]'
                  : 'bg-[#0B0D12] border-white/10 text-zinc-400 hover:text-white'
              )}
            >
              {origin === 'ALL'
                ? 'All Nationalities'
                : origin === 'IND'
                  ? 'India'
                  : 'Overseas'}
            </button>
          ))}

          <select
            value={filters.minPoints}
            onChange={(e) => update({ minPoints: Number(e.target.value) })}
            className="px-3 py-1 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-[#D4AF37]"
          >
            <option value={0}>Any STROOM Points</option>
            <option value={10}>10 Pts (Icons)</option>
            <option value={9}>9+ Pts</option>
            <option value={8}>8+ Pts</option>
            <option value={7}>7+ Pts</option>
          </select>

          <button
            type="button"
            onClick={() => update({ deccanOnly: !filters.deccanOnly })}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border transition cursor-pointer',
              filters.deccanOnly
                ? 'bg-amber-500/20 border-amber-400/50 text-[#F5C451]'
                : 'bg-[#0B0D12] border-white/10 text-zinc-400 hover:text-white'
            )}
          >
            <Star className="w-3.5 h-3.5 fill-current" />
            Deccan Legends (★)
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => onChange(INITIAL_PLAYER_FILTERS)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>

        <div className="text-xs font-mono text-zinc-400 tabular-nums">
          Showing <span className="text-white font-semibold">{totalMatched}</span> of{' '}
          {totalPool} players
        </div>
      </div>
    </div>
  );
}
