import { useMemo } from 'react';
import { CheckCircle2, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AuctionSet, AuctionSettings, Player } from '../../types';
import { cn } from '../../utils/cn';
import { computeAllSetsProgress } from '../../utils/setProgress';

interface SetProgressTrackerProps {
  sets: AuctionSet[];
  players: Player[];
  room: AuctionSettings | null;
}

export function SetProgressTracker({
  sets,
  players,
  room,
}: SetProgressTrackerProps) {
  const progressList = useMemo(
    () => computeAllSetsProgress(sets, players),
    [sets, players]
  );

  const completedSetsCount = progressList.filter(
    (s) => s.set.status === 'completed'
  ).length;
  const totalResolvedPlayers = progressList.reduce(
    (sum, s) => sum + s.resolvedCount,
    0
  );
  const totalPlayers = progressList.reduce((sum, s) => sum + s.totalPlayers, 0);
  const overallPct =
    totalPlayers > 0 ? Math.round((totalResolvedPlayers / totalPlayers) * 100) : 0;

  if (progressList.length === 0) return null;

  return (
    <div className="charcoal-surface rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Layers className="w-5 h-5 text-[#F5C451]" />
          <div>
            <h3 className="font-display text-lg uppercase tracking-wider text-white">
              Official Auction Set Progress Tracker
            </h3>
            <p className="text-xs text-zinc-400">
              {completedSetsCount} of {progressList.length} sets completed •{' '}
              {totalResolvedPlayers} / {totalPlayers} lots resolved ({overallPct}%)
            </p>
          </div>
        </div>

        <Link
          to="/rules"
          className="text-xs font-medium text-[#F5C451] hover:underline"
        >
          Full Set Schedule →
        </Link>
      </div>

      <div className="h-2 rounded-full bg-zinc-900 overflow-hidden border border-white/5">
        <div
          className="h-full bg-gradient-to-r from-[#B8860B] via-[#D4AF37] to-[#F5C451] transition-all"
          style={{ width: `${overallPct}%` }}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-13 gap-2">
        {progressList.map((item) => {
          const isActive =
            room?.currentSetId === item.set.setId || item.set.status === 'active';
          const isCompleted = item.set.status === 'completed';

          return (
            <div
              key={item.set.setId}
              title={`${item.set.setId} — ${item.set.name} (${item.soldCount} Sold, ${item.unsoldCount} Unsold, ${item.availableCount} Avail)`}
              className={cn(
                'rounded-xl p-2.5 border text-left transition space-y-1.5',
                isActive
                  ? 'bg-[#1D180B] border-[#F5C451] ring-1 ring-[#F5C451]/50'
                  : isCompleted
                    ? 'bg-emerald-950/25 border-emerald-500/35'
                    : 'bg-[#0C0E13] border-white/10'
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={cn(
                    'font-mono text-xs font-bold',
                    isActive
                      ? 'text-[#F5C451]'
                      : isCompleted
                        ? 'text-emerald-300'
                        : 'text-zinc-300'
                  )}
                >
                  {item.set.setId}
                </span>
                {isCompleted ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : isActive ? (
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-live-dot shrink-0" />
                ) : null}
              </div>

              <div className="h-1 rounded-full bg-zinc-900 overflow-hidden">
                <div
                  className={cn(
                    'h-full transition-all',
                    isCompleted ? 'bg-emerald-400' : 'bg-[#D4AF37]'
                  )}
                  style={{ width: `${item.completionPercent}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 tabular-nums">
                <span>
                  {item.resolvedCount}/{item.totalPlayers}
                </span>
                <span>{item.completionPercent}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
