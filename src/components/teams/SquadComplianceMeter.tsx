import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { Team } from '../../types';
import { formatInr } from '../../utils/currency';
import { calculateMaxAllowedBidRupees } from '../../utils/rules';

export function SquadComplianceMeter({ team }: { team: Team }) {
  const minMet = team.playersCount >= team.minSquadSize;
  const slotsToMin = Math.max(0, team.minSquadSize - team.playersCount);
  const maxSafeBid = calculateMaxAllowedBidRupees(team);

  return (
    <div className="charcoal-surface rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-base uppercase tracking-wider text-white">
          Franchise Compliance & Purse Guardrails
        </h3>
        {minMet ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Minimum Squad ({team.minSquadSize}) Met
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold">
            <AlertCircle className="w-3.5 h-3.5" />
            Needs {slotsToMin} more {slotsToMin === 1 ? 'player' : 'players'} for min{' '}
            {team.minSquadSize}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-3">
          <div className="text-[11px] text-zinc-400 uppercase tracking-wider">
            Squad Size
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
            {team.playersCount}{' '}
            <span className="text-xs text-zinc-500">/ {team.maxSquadSize} max</span>
          </div>
        </div>

        <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-3">
          <div className="text-[11px] text-zinc-400 uppercase tracking-wider">
            Overseas Slots
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-sky-300 tabular-nums">
            {team.overseasPlayersCount}{' '}
            <span className="text-xs text-zinc-500">/ {team.maxOverseas} max</span>
          </div>
        </div>

        <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-3">
          <div className="text-[11px] text-zinc-400 uppercase tracking-wider">
            Remaining Purse
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-[#F5C451] tabular-nums">
            {formatInr(team.remainingPurseInRupees)}
          </div>
        </div>

        <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-3">
          <div className="text-[11px] text-zinc-400 uppercase tracking-wider">
            Max Safe Bid
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-300 tabular-nums">
            {formatInr(maxSafeBid)}
          </div>
        </div>
      </div>

      <p className="text-xs text-zinc-400">
        Playing XI Rule: Max 4 Overseas players in Playing XI. If 4 Overseas start in the
        XI, the Impact Player must be Indian.
      </p>
    </div>
  );
}
