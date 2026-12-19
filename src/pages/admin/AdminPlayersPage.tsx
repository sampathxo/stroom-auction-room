import { useMemo, useState } from 'react';
import { Ban, Gavel, PlayCircle, RotateCcw, Shuffle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SellPlayerModal } from '../../components/admin/SellPlayerModal';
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
import { useTeams } from '../../hooks/useTeams';
import {
  bringPlayerToStage,
  markPlayerUnsoldDirect,
  sellPlayerDirect,
} from '../../services/auctionService';
import { reopenUnsoldPlayersForAcceleratedRound } from '../../services/playerService';
import type { Player } from '../../types';
import { formatInr } from '../../utils/currency';

const PAGE_SIZE = 40;

export function AdminPlayersPage() {
  const { uid } = useAuth();
  const { players, loading } = usePlayers();
  const { sets } = useSets();
  const { teams } = useTeams();
  const navigate = useNavigate();

  const [filters, setFilters] = useState<PlayerFilters>(INITIAL_PLAYER_FILTERS);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [sellModalPlayer, setSellModalPlayer] = useState<Player | null>(null);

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

  const randomEligibleInList = useMemo(
    () =>
      filtered.filter(
        (p) => p.status === 'available' || p.status === 'unsold'
      ),
    [filtered]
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

  async function handlePickRandomFromList(): Promise<void> {
    if (!uid || randomEligibleInList.length === 0) return;
    const chosen =
      randomEligibleInList[
        Math.floor(Math.random() * randomEligibleInList.length)
      ];
    await handleStagePlayer(chosen.playerId);
  }

  async function handleMarkUnsold(player: Player): Promise<void> {
    if (!uid) return;
    setBusy(true);
    setNotice(null);
    try {
      await markPlayerUnsoldDirect(player.playerId, uid);
      setNotice(`${player.name} marked UNSOLD.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to mark player unsold.');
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

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy || randomEligibleInList.length === 0}
            onClick={handlePickRandomFromList}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F5C451] text-xs font-bold uppercase tracking-wider hover:bg-[#D4AF37]/25 disabled:opacity-40 cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
            Random Pick ({randomEligibleInList.length})
          </button>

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
        renderActions={(player) => {
          const isEligible =
            player.status === 'available' ||
            player.status === 'live' ||
            player.status === 'unsold';
          if (!isEligible) return null;

          return (
            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
              {(player.status === 'available' || player.status === 'live') && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setSellModalPlayer(player)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 text-[#090A0D] text-xs font-bold uppercase tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer"
                  >
                    <Gavel className="w-3.5 h-3.5" />
                    SOLD
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleMarkUnsold(player)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold uppercase tracking-wider hover:bg-rose-500/25 disabled:opacity-40 cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    UNSOLD
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStagePlayer(player.playerId)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F5C451] text-xs font-semibold hover:bg-[#D4AF37]/25 disabled:opacity-40 cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                Stage
              </button>
            </div>
          );
        }}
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

      {sellModalPlayer && (
        <SellPlayerModal
          player={sellModalPlayer}
          teams={teams}
          initialTeamId={null}
          initialPriceInRupees={sellModalPlayer.basePriceInRupees}
          busy={busy}
          onConfirmSold={async (teamId, finalPriceInRupees) => {
            if (!uid) return;
            setBusy(true);
            setNotice(null);
            try {
              await sellPlayerDirect(
                sellModalPlayer.playerId,
                teamId,
                finalPriceInRupees,
                uid
              );
              setNotice(
                `SOLD! ${sellModalPlayer.name} assigned for ${formatInr(finalPriceInRupees)}.`
              );
              setSellModalPlayer(null);
            } catch (err) {
              setNotice(err instanceof Error ? err.message : 'Sale failed.');
            } finally {
              setBusy(false);
            }
          }}
          onClose={() => setSellModalPlayer(null)}
        />
      )}
    </div>
  );
}
