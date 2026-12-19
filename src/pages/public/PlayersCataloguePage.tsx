import { useMemo, useState } from 'react';
import { FirebaseConfigNotice } from '../../components/common/FirebaseConfigNotice';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { PlayerFilterBar } from '../../components/players/PlayerFilterBar';
import {
  INITIAL_PLAYER_FILTERS,
  type PlayerFilters,
} from '../../components/players/playerFilters';
import { PlayerTable } from '../../components/players/PlayerTable';
import { isFirebaseConfigured } from '../../firebase/config';
import { usePlayers } from '../../hooks/usePlayers';
import { useSets } from '../../hooks/useSets';

const PAGE_SIZE = 40;

export function PlayersCataloguePage() {
  const { players, loading, error } = usePlayers();
  const { sets } = useSets();
  const [filters, setFilters] = useState<PlayerFilters>(INITIAL_PLAYER_FILTERS);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return players.filter((p) => {
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.country.toLowerCase().includes(q) &&
        !p.setId.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (filters.setCode !== 'ALL' && p.setId !== filters.setCode) return false;
      if (filters.role !== 'ALL' && p.role !== filters.role) return false;
      if (filters.country !== 'ALL' && p.country !== filters.country) return false;
      if (filters.origin === 'IND' && p.nationalityType === 'Overseas') return false;
      if (filters.origin === 'OS' && p.nationalityType !== 'Overseas') return false;
      if (filters.status !== 'ALL' && p.status !== filters.status) return false;
      if (filters.minPoints > 0 && p.points < filters.minPoints) return false;
      if (filters.deccanOnly && !p.isPinnedDeccanLegend) return false;
      return true;
    });
  }, [players, filters]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  if (!isFirebaseConfigured) return <FirebaseConfigNotice />;
  if (loading) return <LoadingScreen label="Loading 400-Player Master Catalogue..." />;
  if (error) {
    return (
      <div className="charcoal-surface rounded-2xl p-6 border border-rose-500/40 text-rose-200 text-sm">
        Failed to load player catalogue: {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
          Official Mega Auction Catalogue
        </p>
        <h1 className="font-display text-3xl sm:text-4xl uppercase tracking-wide text-white mt-1">
          400-Player Master Pool
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          254 India • 146 Overseas • STROOM Rated Points 10 → 6 • Base Prices ₹2.00 Cr
          to ₹30 Lakh
        </p>
      </div>

      <PlayerFilterBar
        filters={filters}
        sets={sets}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        totalMatched={filtered.length}
        totalPool={players.length}
      />

      <PlayerTable players={pageItems} />

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs font-mono text-zinc-400">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3.5 py-1.5 rounded-lg bg-[#11131A] border border-white/10 text-xs font-medium text-zinc-200 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3.5 py-1.5 rounded-lg bg-[#11131A] border border-white/10 text-xs font-medium text-zinc-200 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
