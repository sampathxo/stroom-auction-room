import { Link } from 'react-router-dom';
import type { Team } from '../../types';
import { formatInr } from '../../utils/currency';
import { calculateMaxAllowedBidRupees } from '../../utils/rules';
import { TeamLogo } from '../common/TeamLogo';

export function TeamCard({ team }: { team: Team }) {
  const pursePercent = Math.max(
    0,
    Math.min(
      100,
      Math.round((team.remainingPurseInRupees / team.initialPurseInRupees) * 100)
    )
  );
  const maxSafeBid = calculateMaxAllowedBidRupees(team);

  return (
    <Link
      to={`/teams/${team.teamId}`}
      className="group charcoal-surface rounded-2xl p-5 space-y-4 hover:border-[#D4AF37]/45 transition relative overflow-hidden"
    >
      <div
        className="absolute inset-x-0 top-0 h-1 opacity-90"
        style={{ backgroundColor: team.primaryColor }}
      />

      <div className="flex items-center gap-3.5">
        <TeamLogo
          teamId={team.teamId}
          src={team.logoPath}
          fallbackSrc={team.fallbackLogoPath}
          alt={team.teamName}
          size="lg"
          className="group-hover:scale-105 transition-transform"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#D4AF37]">
              {team.shortCode}
            </span>
            <span className="text-[11px] font-mono text-zinc-400">
              {team.playersCount}/{team.maxSquadSize} Players
            </span>
          </div>
          <h3 className="font-display text-xl uppercase tracking-wide text-white truncate">
            {team.teamName}
          </h3>
          <p className="text-xs text-zinc-500 truncate">{team.tagline}</p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-zinc-400">Remaining Purse</span>
          <span className="font-mono text-base font-bold text-[#F5C451] tabular-nums">
            {formatInr(team.remainingPurseInRupees)}
          </span>
        </div>
        <div className="h-2 rounded-full bg-zinc-900 overflow-hidden border border-white/5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#B8860B] to-[#F5C451] transition-all"
            style={{ width: `${pursePercent}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-zinc-500 font-mono tabular-nums">
          <span>Max Safe Bid: {formatInr(maxSafeBid)}</span>
          <span>
            OS {team.overseasPlayersCount}/{team.maxOverseas}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-white/5 text-center">
        {(
          [
            ['BAT', team.roleCounts.Batsman],
            ['WK', team.roleCounts.Wicketkeeper],
            ['AR', team.roleCounts['All-Rounder']],
            ['BOWL', team.roleCounts.Bowler],
          ] as const
        ).map(([label, count]) => (
          <div key={label} className="rounded-lg bg-[#0C0E13] py-1.5 px-1">
            <div className="text-[10px] text-zinc-500 font-semibold">{label}</div>
            <div className="font-mono text-xs font-bold text-zinc-200 tabular-nums">
              {count}
            </div>
          </div>
        ))}
      </div>
    </Link>
  );
}
