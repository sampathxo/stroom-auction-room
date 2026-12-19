import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { FirebaseConfigNotice } from '../../components/common/FirebaseConfigNotice';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { TeamLogo } from '../../components/common/TeamLogo';
import { CATALOGUE_COUNTRIES } from '../../components/players/playerFilters';
import { PlayerTable } from '../../components/players/PlayerTable';
import { SquadComplianceMeter } from '../../components/teams/SquadComplianceMeter';
import { isFirebaseConfigured } from '../../firebase/config';
import { usePlayers } from '../../hooks/usePlayers';
import { useTeams } from '../../hooks/useTeams';
import type { PlayerRole } from '../../types';
import { formatInr } from '../../utils/currency';

export function TeamDetailPage() {
  const { teamId } = useParams<{ teamId: string }>();
  const { teams, loading: teamsLoading } = useTeams();
  const { players, loading: playersLoading } = usePlayers();

  const [roleFilter, setRoleFilter] = useState<PlayerRole | 'ALL'>('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');

  const team = useMemo(
    () => teams.find((t) => t.teamId === teamId) ?? null,
    [teams, teamId]
  );

  const squad = useMemo(
    () =>
      players
        .filter((p) => p.status === 'sold' && p.soldTeamId === teamId)
        .sort((a, b) => (b.soldPriceInRupees ?? 0) - (a.soldPriceInRupees ?? 0)),
    [players, teamId]
  );

  const filteredSquad = useMemo(
    () =>
      squad.filter((p) => {
        if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
        if (countryFilter !== 'ALL' && p.country !== countryFilter) return false;
        return true;
      }),
    [squad, roleFilter, countryFilter]
  );

  if (!isFirebaseConfigured) return <FirebaseConfigNotice />;
  if (teamsLoading || playersLoading) {
    return <LoadingScreen label="Loading Franchise Roster..." />;
  }

  if (!team) {
    return (
      <div className="charcoal-surface rounded-2xl p-8 text-center space-y-4">
        <h2 className="font-display text-2xl uppercase text-white">
          Franchise Not Found
        </h2>
        <Link
          to="/teams"
          className="inline-flex items-center gap-2 text-sm text-[#F5C451] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Team Directory
        </Link>
      </div>
    );
  }

  const totalSpent = team.initialPurseInRupees - team.remainingPurseInRupees;
  const remainingSlots = Math.max(0, team.maxSquadSize - team.playersCount);

  return (
    <div className="space-y-6">
      <Link
        to="/teams"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-[#F5C451] transition"
      >
        <ArrowLeft className="w-4 h-4" /> Back to All 10 Franchises
      </Link>

      <div className="charcoal-surface gold-border-glow rounded-2xl p-6 sm:p-8 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 90% 20%, ${team.primaryColor}, transparent 65%)`,
          }}
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <TeamLogo
              teamId={team.teamId}
              src={team.logoPath}
              fallbackSrc={team.fallbackLogoPath}
              alt={team.teamName}
              size="xl"
            />
            <div>
              <span className="text-xs font-mono font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
                {team.shortCode} • {team.city}
              </span>
              <h1 className="font-display text-3xl sm:text-5xl uppercase tracking-wide text-white mt-0.5">
                {team.teamName}
              </h1>
              <p className="text-sm text-zinc-400 mt-1">{team.tagline}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-xl bg-[#0B0D12]/90 border border-white/10 p-3">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                Purchased
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
                {team.playersCount}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0D12]/90 border border-white/10 p-3">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                Total Spent
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-emerald-300 tabular-nums">
                {formatInr(totalSpent)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0D12]/90 border border-white/10 p-3">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                Purse Left
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-[#F5C451] tabular-nums">
                {formatInr(team.remainingPurseInRupees)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0D12]/90 border border-white/10 p-3">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                Slots Left
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-zinc-200 tabular-nums">
                {remainingSlots}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0D12]/90 border border-white/10 p-3">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                Overseas
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-sky-300 tabular-nums">
                {team.overseasPlayersCount} / {team.maxOverseas}
              </div>
            </div>
          </div>
        </div>
      </div>

      <SquadComplianceMeter team={team} />

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl uppercase tracking-wider text-white">
            Purchased Players ({filteredSquad.length} of {squad.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) =>
                setRoleFilter(e.target.value as PlayerRole | 'ALL')
              }
              className="px-3 py-1.5 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="ALL">All Roles</option>
              <option value="Batsman">Batsman</option>
              <option value="Bowler">Bowler</option>
              <option value="All-Rounder">All-Rounder</option>
              <option value="Wicketkeeper">Wicketkeeper</option>
            </select>

            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="ALL">All Countries</option>
              {CATALOGUE_COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <PlayerTable players={filteredSquad} />
      </div>
    </div>
  );
}
