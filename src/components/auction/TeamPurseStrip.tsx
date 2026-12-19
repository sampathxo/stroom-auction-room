import { Link } from 'react-router-dom';
import type { Team } from '../../types';
import { cn } from '../../utils/cn';
import { formatShortInr } from '../../utils/currency';
import { TeamLogo } from '../common/TeamLogo';

interface TeamPurseStripProps {
  teams: Team[];
  leadingTeamId?: string | null;
}

export function TeamPurseStrip({ teams, leadingTeamId }: TeamPurseStripProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm uppercase tracking-[0.2em] text-[#D4AF37]">
          Franchise Purses & Squads
        </h3>
        <Link
          to="/teams"
          className="text-xs text-zinc-400 hover:text-[#F5C451] transition"
        >
          View All 10 Squads →
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
        {teams.map((team) => {
          const isLeading = team.teamId === leadingTeamId;
          return (
            <Link
              key={team.teamId}
              to={`/teams/${team.teamId}`}
              className={cn(
                'rounded-xl p-2.5 border transition flex flex-col gap-2 bg-[#11131A] hover:border-[#D4AF37]/50',
                isLeading
                  ? 'border-[#F5C451] ring-1 ring-[#F5C451]/50 bg-[#1B170C]'
                  : 'border-white/10'
              )}
            >
              <div className="flex items-center gap-2">
                <TeamLogo
                  teamId={team.teamId}
                  src={team.logoPath}
                  fallbackSrc={team.fallbackLogoPath}
                  alt={team.teamName}
                  size="xs"
                />
                <span className="font-display text-xs uppercase tracking-wider font-bold text-white truncate">
                  {team.shortCode}
                </span>
              </div>

              <div className="space-y-0.5">
                <div className="font-mono text-xs font-bold text-[#F5C451] tabular-nums">
                  {formatShortInr(team.remainingPurseInRupees)}
                </div>
                <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono tabular-nums">
                  <span>
                    {team.playersCount}/{team.maxSquadSize}
                  </span>
                  <span>OS {team.overseasPlayersCount}/8</span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
