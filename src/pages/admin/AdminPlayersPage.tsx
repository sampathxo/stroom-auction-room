import { useMemo, useState } from 'react';
import { PlayCircle, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { PlayerFilterBar } from '../../components/players/PlayerFilterBar';
import {
  INITIAL_PLAYER_FILTERS,
  type PlayerFilters,
} from '../../components/players/playerFilters';
import { PlayerTable } from '../../components/players/PlayerTable';
import { useAuth } from '../../hooks/useAuth';
import { usePlayers } from '../../hooks/usePlayers';
import { useSets } from '../../hooks/useSets';
import { bringPlayerToStage } from '../../services/auctionService';
import { reopenUnsoldPlayersForAcceleratedRound } from '../../services/playerService';

const PAGE_SIZE = 40;

export function AdminPlayersPage() {
  const { uid } = useAuth();
  const { players, loading } = usePlayers();
  const { sets } = useSets();
  const navigate = useNavigate();

  const [filters, setFilters] = useState<PlayerFilters>(INITIAL_PLAYER_FILTERS);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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

  const unsoldCount = useMemo(
    () => players.filter((p) => p.status === 'unsold').length,
    [players]
  );

  async function handleStagePlayer(playerId: string): Promise<void> {
    if (!uid) return;
    setBusy(true);
    setNotice(null);
    try {
      await bringPlayerToStage(playerId, uid);
      navigate('/admin/auction');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to stage player.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAcceleratedRound(): Promise<void> {
    setBusy(true);
    setNotice(null);
    try {
      const count = await reopenUnsoldPlayersForAcceleratedRound(uid ?? undefined);
      setNotice(
        count > 0
          ? `Re-opened ${count} unsold players to "available" for the Accelerated Round.`
          : 'There are currently no unsold players to re-open.'
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Accelerated round failed.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingScreen label="Loading 400-Player Pool..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
            Admin Pool Control
          </p>
          <h1 className="font-display text-3xl uppercase tracking-wide text-white mt-1">
            Player Pool & Accelerated Round
          </h1>
        </div>

        <button
          type="button"
          disabled={busy || unsoldCount === 0}
          onClick={handleAcceleratedRound}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300 text-xs font-bold uppercase tracking-wider hover:bg-amber-500/25 disabled:opacity-40 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Re-Open Unsold Pool ({unsoldCount})
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#151821] border border-[#D4AF37]/40 px-4 py-3 text-xs text-zinc-200">
          {notice}
        </div>
      )}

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

      <PlayerTable
        players={pageItems}
        renderActions={(player) =>
          player.status === 'available' || player.status === 'unsold' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleStagePlayer(player.playerId)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F5C451] text-xs font-semibold hover:bg-[#D4AF37]/25 cursor-pointer"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              Stage
            </button>
          ) : null
        }
      />

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-zinc-400">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3.5 py-1.5 rounded-lg bg-[#11131A] border border-white/10 text-xs text-zinc-200 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3.5 py-1.5 rounded-lg bg-[#11131A] border border-white/10 text-xs text-zinc-200 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
