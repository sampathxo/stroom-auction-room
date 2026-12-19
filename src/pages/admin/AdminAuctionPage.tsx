import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  Gavel,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { BidControlPad } from '../../components/admin/BidControlPad';
import { FranchiseBidGrid } from '../../components/admin/FranchiseBidGrid';
import { ReopenSetModal } from '../../components/admin/ReopenSetModal';
import { ReverseSaleModal } from '../../components/admin/ReverseSaleModal';
import { SellPlayerModal } from '../../components/admin/SellPlayerModal';
import { BidTicker } from '../../components/auction/BidTicker';
import { LiveStageCard } from '../../components/auction/LiveStageCard';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import {
  DeccanLegendBadge,
  PlayerStatusBadge,
  PointsBadge,
  RoleBadge,
} from '../../components/common/StatusBadge';
import { TeamLogo } from '../../components/common/TeamLogo';
import { useAuctionRoom } from '../../hooks/useAuctionRoom';
import { useAuth } from '../../hooks/useAuth';
import { useBids } from '../../hooks/useBids';
import { usePlayers } from '../../hooks/usePlayers';
import { useSets } from '../../hooks/useSets';
import { useTeams } from '../../hooks/useTeams';
import {
  activateAuctionSet,
  advanceToNextSet,
  bringPlayerToStage,
  clearStageToIdle,
  hammerSold,
  hammerUnsold,
  markPlayerUnsoldDirect,
  placeBid,
  reopenCompletedSet,
  reversePlayerSale,
  sellPlayerDirect,
  togglePauseAuction,
  undoLastBid,
} from '../../services/auctionService';
import type { Player } from '../../types';
import { cn } from '../../utils/cn';
import {
  formatInr,
  getStandardIncrementRupees,
  lakhsToRupees,
} from '../../utils/currency';
import { computeAllSetsProgress } from '../../utils/setProgress';

export function AdminAuctionPage() {
  const { uid } = useAuth();
  const { room, loading: roomLoading } = useAuctionRoom();
  const { teams, loading: teamsLoading } = useTeams();
  const { players, loading: playersLoading } = usePlayers();
  const { sets, loading: setsLoading } = useSets();
  const { bids } = useBids(35);

  const [selectedIncrementRupees, setSelectedIncrementRupees] =
    useState<number>(1_000_000);
  const [customBidLakhs, setCustomBidLakhs] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [sellModalPlayer, setSellModalPlayer] = useState<Player | null>(null);
  const [reverseModalPlayer, setReverseModalPlayer] = useState<Player | null>(null);
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [selectedSetOverride, setSelectedSetOverride] = useState<string | null>(null);

  const allSetsProgress = useMemo(
    () => computeAllSetsProgress(sets, players),
    [sets, players]
  );

  const roomSetId = room?.currentSetId ?? null;

  const defaultActiveSetId = useMemo(() => {
    if (roomSetId && sets.some((s) => s.setId === roomSetId)) {
      return roomSetId;
    }
    const active = sets.find((s) => s.status === 'active');
    if (active) return active.setId;
    return sets[0]?.setId ?? 'M1';
  }, [roomSetId, sets]);

  const activeSetId =
    selectedSetOverride && sets.some((s) => s.setId === selectedSetOverride)
      ? selectedSetOverride
      : defaultActiveSetId;

  const activeSetProgress = useMemo(
    () => allSetsProgress.find((s) => s.set.setId === activeSetId) ?? null,
    [allSetsProgress, activeSetId]
  );

  const nextOrderedSet = useMemo(() => {
    if (!activeSetProgress) return null;
    return (
      sets.find((s) => s.order === activeSetProgress.set.order + 1) ?? null
    );
  }, [sets, activeSetProgress]);

  const currentPlayerId = room?.currentPlayerId ?? null;
  const currentLeadingTeamId = room?.currentLeadingTeamId ?? null;

  const currentPlayer = useMemo(
    () =>
      currentPlayerId
        ? players.find((p) => p.playerId === currentPlayerId) ?? null
        : null,
    [players, currentPlayerId]
  );

  const leadingTeam = useMemo(
    () =>
      currentLeadingTeamId
        ? teams.find((t) => t.teamId === currentLeadingTeamId) ?? null
        : null,
    [teams, currentLeadingTeamId]
  );

  const teamMap = useMemo(
    () => new Map(teams.map((t) => [t.teamId, t])),
    [teams]
  );

  const activeSetPlayers = useMemo(
    () =>
      players
        .filter((p) => p.setId === activeSetId)
        .sort((a, b) => a.setOrder - b.setOrder),
    [players, activeSetId]
  );

  const nextUnfinishedPlayer = useMemo(
    () =>
      activeSetPlayers.find(
        (p) => p.status === 'available' || p.status === 'live'
      ) ?? null,
    [activeSetPlayers]
  );

  const isPaused = room?.auctionStatus === 'paused';
  const isSetInitializedInRoom = Boolean(room?.currentSetId);
  const allPlayersResolvedInActiveSet = Boolean(activeSetProgress?.allResolved);

  const randomEligiblePlayers = useMemo(() => {
    const inActiveSet = activeSetPlayers.filter(
      (p) =>
        (p.status === 'available' || p.status === 'live') &&
        p.playerId !== currentPlayerId
    );
    if (inActiveSet.length > 0) return inActiveSet;
    return players.filter(
      (p) =>
        (p.status === 'available' || p.status === 'live') &&
        p.playerId !== currentPlayerId
    );
  }, [activeSetPlayers, players, currentPlayerId]);

  const nextBidInRupees = useMemo(() => {
    if (customBidLakhs.trim() !== '' && Number(customBidLakhs) > 0) {
      return lakhsToRupees(Number(customBidLakhs));
    }
    if (!currentPlayer || !room) return 0;
    if (room.bidCount === 0 && room.currentLeadingTeamId === null) {
      return currentPlayer.basePriceInRupees;
    }
    return room.currentBidInRupees + selectedIncrementRupees;
  }, [customBidLakhs, currentPlayer, room, selectedIncrementRupees]);

  async function runAction(
    fn: () => Promise<void>,
    successMsg?: string
  ): Promise<void> {
    setActionError(null);
    setActionSuccess(null);
    setBusy(true);
    try {
      await fn();
      setCustomBidLakhs('');
      if (successMsg) setActionSuccess(successMsg);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Auction action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePickRandomPlayer(): Promise<void> {
    if (randomEligiblePlayers.length === 0) return;
    const chosen =
      randomEligiblePlayers[
        Math.floor(Math.random() * randomEligiblePlayers.length)
      ];
    await runAction(async () => {
      await bringPlayerToStage(chosen.playerId, uid!);
      setSelectedSetOverride(null);
      setSelectedIncrementRupees(
        getStandardIncrementRupees(chosen.basePriceInRupees)
      );
    }, `Randomly staged #${chosen.setOrder} ${chosen.name} (${chosen.setId}).`);
  }

  if (roomLoading || teamsLoading || playersLoading || setsLoading) {
    return <LoadingScreen label="Restoring Live Auction Progress from Supabase..." />;
  }

  if (teams.length === 0 || players.length === 0) {
    return (
      <div className="charcoal-surface rounded-2xl p-8 text-center space-y-3">
        <h2 className="font-display text-2xl uppercase text-white">
          Database Seed Required
        </h2>
        <p className="text-sm text-zinc-400">
          Import the 10 franchises and 400 players from Data Import before running
          live auction management.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {actionError && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-4 text-xs sm:text-sm text-rose-200 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-4 text-xs sm:text-sm text-emerald-200 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      <div className="charcoal-surface gold-border-glow rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded bg-[#D4AF37]/20 border border-[#D4AF37]/40 font-mono text-xs font-bold text-[#F5C451]">
                Set {activeSetId}
                {activeSetProgress
                  ? ` (#${activeSetProgress.set.order}/${sets.length})`
                  : ''}
              </span>
              <span
                className={cn(
                  'px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border',
                  isPaused
                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                    : allPlayersResolvedInActiveSet
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                )}
              >
                {isPaused
                  ? 'Auction Paused'
                  : allPlayersResolvedInActiveSet
                    ? 'Set Completed'
                    : 'Set In Progress'}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-wide text-white">
              {activeSetProgress?.set.name ?? 'Active Auction Set'}
            </h1>
            {activeSetProgress && (
              <p className="text-xs font-mono text-zinc-400">
                Total: {activeSetProgress.totalPlayers} • Sold:{' '}
                <span className="text-emerald-300">
                  {activeSetProgress.soldCount}
                </span>{' '}
                • Unsold:{' '}
                <span className="text-rose-300">
                  {activeSetProgress.unsoldCount}
                </span>{' '}
                • Available:{' '}
                <span className="text-sky-300">
                  {activeSetProgress.availableCount}
                </span>{' '}
                • {activeSetProgress.completionPercent}% Complete
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Browse auction set"
              value={activeSetId}
              onChange={(e) => setSelectedSetOverride(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/15 text-xs font-semibold text-white focus:outline-none focus:border-[#D4AF37]"
            >
              {sets.map((s) => (
                <option key={s.setId} value={s.setId}>
                  #{s.order} {s.setId} — {s.name.split('—')[0]?.trim()}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={busy || isPaused || randomEligiblePlayers.length === 0}
              onClick={handlePickRandomPlayer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F5C451] text-xs font-bold uppercase tracking-wider hover:bg-[#D4AF37]/25 disabled:opacity-40 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Random Player
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => togglePauseAuction(!isPaused, uid!),
                  !isPaused ? 'Auction paused.' : 'Auction resumed.'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300 text-xs font-bold uppercase tracking-wider hover:bg-amber-500/25 disabled:opacity-50 cursor-pointer"
            >
              {isPaused ? (
                <>
                  <Play className="w-3.5 h-3.5" /> Resume Auction
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" /> Pause Auction
                </>
              )}
            </button>

            {!isSetInitializedInRoom && (
              <button
                type="button"
                disabled={busy || isPaused}
                onClick={() =>
                  runAction(async () => {
                    await activateAuctionSet(activeSetId, uid!);
                    setSelectedSetOverride(null);
                  }, `Started set ${activeSetId}.`)
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5C451] text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Start Set {activeSetId}
              </button>
            )}

            {nextUnfinishedPlayer &&
              nextUnfinishedPlayer.playerId !== room?.currentPlayerId && (
                <button
                  type="button"
                  disabled={busy || isPaused}
                  onClick={() =>
                    runAction(async () => {
                      await bringPlayerToStage(nextUnfinishedPlayer.playerId, uid!);
                      setSelectedSetOverride(null);
                      setSelectedIncrementRupees(
                        getStandardIncrementRupees(
                          nextUnfinishedPlayer.basePriceInRupees
                        )
                      );
                    }, `Staged next player: ${nextUnfinishedPlayer.name}`)
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5C451] text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer"
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  Process Next: #{nextUnfinishedPlayer.setOrder}{' '}
                  {nextUnfinishedPlayer.name}
                </button>
              )}

            {allPlayersResolvedInActiveSet && (
              <>
                <button
                  type="button"
                  disabled={busy || isPaused}
                  onClick={() =>
                    runAction(async () => {
                      const nextId = await advanceToNextSet(activeSetId, uid!);
                      setSelectedSetOverride(null);
                      setActionSuccess(
                        nextOrderedSet
                          ? `Set ${activeSetId} completed. Advanced to ${nextId}.`
                          : 'All 26 auction sets completed!'
                      );
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer"
                >
                  {nextOrderedSet
                    ? `NEXT SET (${nextOrderedSet.setId})`
                    : 'Complete Final Set'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                {activeSetProgress?.set.status === 'completed' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setShowReopenModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-300 text-xs font-semibold hover:bg-amber-500/20 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reopen Set
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="divide-y divide-white/10">
          {activeSetPlayers.map((p) => {
            const isAvailable = p.status === 'available' || p.status === 'live';
            const isNextInOrder = nextUnfinishedPlayer?.playerId === p.playerId;
            const isSold = p.status === 'sold';
            const soldTeam = p.soldTeamId ? teamMap.get(p.soldTeamId) : undefined;
            const isCurrentStage = room?.currentPlayerId === p.playerId;

            return (
              <div
                key={p.playerId}
                className={cn(
                  'py-3.5 px-3 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition',
                  isCurrentStage
                    ? 'bg-[#1D180B] border border-[#F5C451]/60'
                    : isNextInOrder
                      ? 'bg-white/[0.03] border border-[#D4AF37]/25'
                      : ''
                )}
              >
                <div className="flex flex-wrap items-center gap-3 min-w-0">
                  <span className="font-mono text-xs text-zinc-500 w-7 shrink-0">
                    #{p.setOrder}
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">{p.name}</span>
                      <PointsBadge points={p.points} />
                      <RoleBadge role={p.role} />
                      {p.isPinnedDeccanLegend && <DeccanLegendBadge compact />}
                      <PlayerStatusBadge status={p.status} />
                      {isNextInOrder && !isCurrentStage && (
                        <span className="px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[#F5C451] text-[10px] font-bold uppercase tracking-wider">
                          Up Next
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-400 mt-1 flex flex-wrap items-center gap-2">
                      <span>{p.country}</span>
                      <span>•</span>
                      <span className="font-mono text-[#F5C451]">
                        Base: {p.basePriceDisplay || formatInr(p.basePriceInRupees)}
                      </span>
                      <span>•</span>
                      <span className="font-mono">Set {p.setId}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isAvailable && (
                    <>
                      <button
                        type="button"
                        disabled={busy || isPaused}
                        title="Confirm SOLD to winning team"
                        onClick={() => setSellModalPlayer(p)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Gavel className="w-3.5 h-3.5" />
                        SOLD
                      </button>

                      <button
                        type="button"
                        disabled={busy || isPaused}
                        onClick={() =>
                          runAction(
                            () => markPlayerUnsoldDirect(p.playerId, uid!),
                            `${p.name} marked UNSOLD.`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold text-xs uppercase tracking-wider hover:bg-rose-500/25 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        UNSOLD
                      </button>

                      {!isCurrentStage && (
                        <button
                          type="button"
                          disabled={busy || isPaused}
                          onClick={() =>
                            runAction(async () => {
                              await bringPlayerToStage(p.playerId, uid!);
                              setSelectedSetOverride(null);
                              setSelectedIncrementRupees(
                                getStandardIncrementRupees(p.basePriceInRupees)
                              );
                            }, `${p.name} staged for live bidding.`)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F5C451] text-xs font-semibold hover:bg-[#D4AF37]/25 disabled:opacity-40 cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          Stage
                        </button>
                      )}
                    </>
                  )}

                  {p.status === 'unsold' && (
                    <button
                      type="button"
                      disabled={busy || isPaused}
                      onClick={() =>
                        runAction(async () => {
                          await bringPlayerToStage(p.playerId, uid!);
                          setSelectedSetOverride(null);
                          setSelectedIncrementRupees(
                            getStandardIncrementRupees(p.basePriceInRupees)
                          );
                        }, `${p.name} re-staged from Unsold Pool.`)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F5C451] text-xs font-semibold hover:bg-[#D4AF37]/25 disabled:opacity-40 cursor-pointer"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      Re-Stage
                    </button>
                  )}

                  {isSold && (
                    <div className="flex flex-wrap items-center gap-3">
                      {soldTeam && (
                        <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                          <TeamLogo
                            teamId={soldTeam.teamId}
                            src={soldTeam.logoPath}
                            fallbackSrc={soldTeam.fallbackLogoPath}
                            alt={soldTeam.teamName}
                            size="xs"
                          />
                          <span className="font-mono text-xs font-bold text-emerald-300">
                            {soldTeam.shortCode} •{' '}
                            {formatInr(p.soldPriceInRupees ?? 0)}
                          </span>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setReverseModalPlayer(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reverse Sale
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5">
          <LiveStageCard
            room={room}
            player={currentPlayer}
            leadingTeam={leadingTeam}
          />

          <BidControlPad
            room={room}
            player={currentPlayer}
            selectedIncrementRupees={selectedIncrementRupees}
            onSelectIncrement={setSelectedIncrementRupees}
            customBidLakhs={customBidLakhs}
            onCustomBidChange={setCustomBidLakhs}
            busy={busy}
            onUndoBid={() => runAction(() => undoLastBid(uid!))}
            onHammerSold={() => runAction(() => hammerSold(uid!))}
            onHammerUnsold={() => runAction(() => hammerUnsold(uid!))}
            onTogglePause={() =>
              runAction(() =>
                togglePauseAuction(room?.auctionStatus !== 'paused', uid!)
              )
            }
            onClearStage={() => runAction(() => clearStageToIdle(uid!))}
          />
        </div>

        <div className="xl:col-span-4">
          <BidTicker bids={bids} />
        </div>
      </div>

      <FranchiseBidGrid
        teams={teams}
        room={room}
        player={currentPlayer}
        nextBidInRupees={nextBidInRupees}
        busy={busy}
        onPlaceBid={(teamId, amountInRupees) =>
          runAction(() => placeBid(teamId, amountInRupees, uid!))
        }
      />

      {sellModalPlayer && (
        <SellPlayerModal
          player={sellModalPlayer}
          teams={teams}
          initialTeamId={
            room?.currentPlayerId === sellModalPlayer.playerId
              ? room.currentLeadingTeamId
              : null
          }
          initialPriceInRupees={
            room?.currentPlayerId === sellModalPlayer.playerId &&
            room.currentBidInRupees > 0
              ? room.currentBidInRupees
              : sellModalPlayer.basePriceInRupees
          }
          busy={busy}
          onConfirmSold={async (teamId, finalPriceInRupees) => {
            await runAction(
              () =>
                sellPlayerDirect(
                  sellModalPlayer.playerId,
                  teamId,
                  finalPriceInRupees,
                  uid!
                ),
              `SOLD! ${sellModalPlayer.name} assigned for ${formatInr(finalPriceInRupees)}.`
            );
            setSellModalPlayer(null);
          }}
          onClose={() => setSellModalPlayer(null)}
        />
      )}

      {reverseModalPlayer && (
        <ReverseSaleModal
          player={reverseModalPlayer}
          busy={busy}
          onConfirmReverse={async (reason) => {
            await runAction(
              () => reversePlayerSale(reverseModalPlayer.playerId, reason, uid!),
              `Sale reversed for ${reverseModalPlayer.name}; team budget and squad restored.`
            );
            setReverseModalPlayer(null);
          }}
          onClose={() => setReverseModalPlayer(null)}
        />
      )}

      {showReopenModal && activeSetProgress && (
        <ReopenSetModal
          setItem={activeSetProgress.set}
          busy={busy}
          onConfirmReopen={async (reason) => {
            await runAction(
              () =>
                reopenCompletedSet(activeSetProgress.set.setId, reason, uid!),
              `Set ${activeSetProgress.set.setId} reopened and logged.`
            );
            setShowReopenModal(false);
          }}
          onClose={() => setShowReopenModal(false)}
        />
      )}
    </div>
  );
}
