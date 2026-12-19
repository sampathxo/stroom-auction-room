import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { TeamLogo } from '../../components/common/TeamLogo';
import { PlayerTable } from '../../components/players/PlayerTable';
import { SquadComplianceMeter } from '../../components/teams/SquadComplianceMeter';
import { usePlayers } from '../../hooks/usePlayers';
import { useTeams } from '../../hooks/useTeams';
import { cn } from '../../utils/cn';
import { formatInr, formatShortInr } from '../../utils/currency';

export function AdminSquadsPage() {
  const { teams, loading: teamsLoading } = useTeams();
  const { players, loading: playersLoading } = usePlayers();
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedTeamId = useMemo(() => {
    const param = searchParams.get('team');
    if (param && teams.some((t) => t.teamId === param)) return param;
    return teams[0]?.teamId ?? null;
  }, [searchParams, teams]);

  const selectedTeam = useMemo(
    () => teams.find((t) => t.teamId === selectedTeamId) ?? null,
    [teams, selectedTeamId]
  );

  const squadPlayers = useMemo(
    () =>
      selectedTeamId
        ? players
            .filter(
              (p) => p.status === 'sold' && p.soldTeamId === selectedTeamId
            )
            .sort(
              (a, b) => (b.soldPriceInRupees ?? 0) - (a.soldPriceInRupees ?? 0)
            )
        : [],
    [players, selectedTeamId]
  );

  if (teamsLoading || playersLoading) {
    return <LoadingScreen label="Loading Franchise Squads..." />;
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
          Roster Inspector
        </p>
        <h1 className="font-display text-3xl uppercase tracking-wide text-white mt-1">
          Team Squads & Compliance
        </h1>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
        {teams.map((team) => {
          const active = team.teamId === selectedTeamId;
          return (
            <button
              key={team.teamId}
              type="button"
              onClick={() => setSearchParams({ team: team.teamId })}
              className={cn(
                'rounded-xl p-2.5 border text-left transition flex flex-col gap-2 cursor-pointer',
                active
                  ? 'bg-[#1D180B] border-[#F5C451] ring-1 ring-[#F5C451]/60'
                  : 'bg-[#11131A] border-white/10 hover:border-[#D4AF37]/50'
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
                <span className="font-display text-xs uppercase font-bold text-white truncate">
                  {team.shortCode}
                </span>
              </div>
              <div className="font-mono text-[11px] text-[#F5C451] tabular-nums">
                {team.playersCount}/{team.maxSquadSize} •{' '}
                {formatShortInr(team.remainingPurseInRupees)}
              </div>
            </button>
          );
        })}
      </div>

      {selectedTeam && (
        <div className="space-y-6">
          <div className="charcoal-surface gold-border-glow rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <TeamLogo
                teamId={selectedTeam.teamId}
                src={selectedTeam.logoPath}
                fallbackSrc={selectedTeam.fallbackLogoPath}
                alt={selectedTeam.teamName}
                size="lg"
              />
              <div>
                <div className="text-xs font-mono uppercase tracking-widest text-[#D4AF37]">
                  {selectedTeam.shortCode} • {selectedTeam.city}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl uppercase text-white">
                  {selectedTeam.teamName}
                </h2>
                <p className="text-xs text-zinc-400">{selectedTeam.tagline}</p>
              </div>
            </div>

            <div className="text-right font-mono">
              <div className="text-xs text-zinc-400">Total Spent</div>
              <div className="text-xl font-bold text-emerald-300 tabular-nums">
                {formatInr(
                  selectedTeam.initialPurseInRupees -
                    selectedTeam.remainingPurseInRupees
                )}
              </div>
            </div>
          </div>

          <SquadComplianceMeter team={selectedTeam} />

          <div className="space-y-3">
            <h3 className="font-display text-lg uppercase tracking-wider text-white">
              Purchased Players ({squadPlayers.length})
            </h3>
            <PlayerTable players={squadPlayers} />
          </div>
        </div>
      )}
    </div>
  );
}
