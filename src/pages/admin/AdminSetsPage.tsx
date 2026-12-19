import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ReopenSetModal } from '../../components/admin/ReopenSetModal';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { useAuctionRoom } from '../../hooks/useAuctionRoom';
import { useAuth } from '../../hooks/useAuth';
import { usePlayers } from '../../hooks/usePlayers';
import { useSets } from '../../hooks/useSets';
import {
  activateAuctionSet,
  advanceToNextSet,
  reopenCompletedSet,
  togglePauseAuction,
} from '../../services/auctionService';
import type { AuctionSet } from '../../types';
import { cn } from '../../utils/cn';
import { computeAllSetsProgress } from '../../utils/setProgress';

export function AdminSetsPage() {
  const { uid } = useAuth();
  const { sets, loading: setsLoading } = useSets();
  const { players, loading: playersLoading } = usePlayers();
  const { room } = useAuctionRoom();
  const navigate = useNavigate();

  const [tierFilter, setTierFilter] = useState<'ALL' | 'Capped' | 'Uncapped'>(
    'ALL'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reopenTarget, setReopenTarget] = useState<AuctionSet | null>(null);

  const progressList = useMemo(
    () => computeAllSetsProgress(sets, players),
    [sets, players]
  );

  const roomSetId = room?.currentSetId ?? null;

  const activeSetProgress = useMemo(() => {
    if (roomSetId) {
      return progressList.find((p) => p.set.setId === roomSetId) ?? null;
    }
    return progressList.find((p) => p.set.status === 'active') ?? null;
  }, [progressList, roomSetId]);

  const firstSet = progressList[0]?.set ?? null;
  const isPaused = room?.auctionStatus === 'paused';

  const filteredSets = useMemo(
    () =>
      progressList.filter((item) =>
        tierFilter === 'ALL' ? true : item.set.tier === tierFilter
      ),
    [progressList, tierFilter]
  );

  async function handleStartAuctionFirstSet(): Promise<void> {
    if (!uid || !firstSet) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await activateAuctionSet(firstSet.setId, uid);
      navigate('/admin/auction');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start set.');
    } finally {
      setBusy(false);
    }
  }

  async function handleNextSet(): Promise<void> {
    if (!uid || !activeSetProgress) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const nextId = await advanceToNextSet(activeSetProgress.set.setId, uid);
      setNotice(`Moved to set ${nextId}.`);
      navigate('/admin/auction');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot advance to next set.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePause(): Promise<void> {
    if (!uid) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await togglePauseAuction(!isPaused, uid);
      setNotice(!isPaused ? 'Auction paused.' : 'Auction resumed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pause/Resume failed.');
    } finally {
      setBusy(false);
    }
  }

  if (setsLoading || playersLoading) {
    return <LoadingScreen label="Loading Official 26-Set Sequence..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
            Auction Set Management
          </p>
          <h1 className="font-display text-3xl uppercase tracking-wide text-white mt-1">
            Official Set Sequence ({sets.length} Sets)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleTogglePause}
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

          {!activeSetProgress && firstSet && (
            <button
              type="button"
              disabled={busy || isPaused}
              onClick={handleStartAuctionFirstSet}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5C451] text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Start First Set ({firstSet.setId})
            </button>
          )}

          {activeSetProgress && (
            <button
              type="button"
              disabled={busy || isPaused || !activeSetProgress.allResolved}
              onClick={handleNextSet}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Next Set <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {(['ALL', 'Capped', 'Uncapped'] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setTierFilter(tier)}
              className={cn(
                'px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer',
                tierFilter === tier
                  ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#F5C451]'
                  : 'bg-[#0B0D12] border-white/10 text-zinc-400 hover:text-white'
              )}
            >
              {tier}
            </button>
          ))}
        </div>

        {activeSetProgress && (
          <div className="text-xs font-mono text-zinc-300">
            Active Set:{' '}
            <span className="text-[#F5C451] font-bold">
              {activeSetProgress.set.setId}
            </span>{' '}
            ({activeSetProgress.availableCount} unfinished)
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-3.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-3.5 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredSets.map((item) => {
          const {
            set,
            totalPlayers,
            soldCount,
            unsoldCount,
            withdrawnCount,
            availableCount,
            completionPercent,
          } = item;
          const isCurrent = room?.currentSetId === set.setId;
          const isCompleted = set.status === 'completed';

          return (
            <div
              key={set.setId}
              className={cn(
                'charcoal-surface rounded-2xl p-5 space-y-4',
                isCurrent && 'gold-border-glow'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-zinc-500">
                      #{set.order}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/35 font-mono text-xs font-bold text-[#F5C451]">
                      {set.setId}
                    </span>
                    <span className="text-[11px] text-zinc-400 uppercase tracking-wider">
                      {set.tier}
                    </span>
                  </div>
                  <h3 className="font-display text-lg uppercase tracking-wide text-white mt-1.5">
                    {set.name}
                  </h3>
                </div>

                <span
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shrink-0',
                    isCompleted
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : set.status === 'active' || isCurrent
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                        : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                  )}
                >
                  {isCompleted
                    ? 'Completed'
                    : isCurrent || set.status === 'active'
                      ? 'Active'
                      : 'Pending'}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
                  <span>Total Players: {totalPlayers}</span>
                  <span className="text-[#F5C451] font-bold">
                    {completionPercent}% Complete
                  </span>
                </div>
                <div className="h-2 rounded-full bg-zinc-900 overflow-hidden">
                  <div
                    className={cn(
                      'h-full transition-all',
                      isCompleted
                        ? 'bg-emerald-400'
                        : 'bg-gradient-to-r from-[#D4AF37] to-[#F5C451]'
                    )}
                    style={{ width: `${completionPercent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono">
                <div className="rounded-lg bg-[#0B0D12] py-2">
                  <div className="text-[10px] text-zinc-500">Sold</div>
                  <div className="font-bold text-emerald-300 tabular-nums">
                    {soldCount}
                  </div>
                </div>
                <div className="rounded-lg bg-[#0B0D12] py-2">
                  <div className="text-[10px] text-zinc-500">Unsold</div>
                  <div className="font-bold text-rose-300 tabular-nums">
                    {unsoldCount}
                    {withdrawnCount > 0 ? ` (+${withdrawnCount}W)` : ''}
                  </div>
                </div>
                <div className="rounded-lg bg-[#0B0D12] py-2">
                  <div className="text-[10px] text-zinc-500">Available</div>
                  <div className="font-bold text-sky-300 tabular-nums">
                    {availableCount}
                  </div>
                </div>
              </div>

              {isCompleted ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setReopenTarget(set)}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-300 text-xs font-semibold hover:bg-amber-500/20 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reopen Completed Set
                </button>
              ) : isCurrent ? (
                <button
                  type="button"
                  onClick={() => navigate('/admin/auction')}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F5C451] text-xs font-bold uppercase tracking-wider hover:bg-[#D4AF37]/25 cursor-pointer"
                >
                  Go to Active Set Queue →
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      {reopenTarget && (
        <ReopenSetModal
          setItem={reopenTarget}
          busy={busy}
          onConfirmReopen={async (reason) => {
            if (!uid) return;
            setBusy(true);
            setError(null);
            try {
              await reopenCompletedSet(reopenTarget.setId, reason, uid);
              setNotice(
                `Set ${reopenTarget.setId} reopened and logged in Auction History & Audit Logs.`
              );
              setReopenTarget(null);
            } finally {
              setBusy(false);
            }
          }}
          onClose={() => setReopenTarget(null)}
        />
      )}
    </div>
  );
}
