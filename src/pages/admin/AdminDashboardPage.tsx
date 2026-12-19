import { useMemo } from 'react';
import {
  CheckCircle2,
  Database,
  Gavel,
  History,
  Layers,
  Radio,
  Shield,
  TrendingUp,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { TeamLogo } from '../../components/common/TeamLogo';
import { useAuctionRoom } from '../../hooks/useAuctionRoom';
import { useBids } from '../../hooks/useBids';
import { usePlayers } from '../../hooks/usePlayers';
import { useSets } from '../../hooks/useSets';
import { useTeams } from '../../hooks/useTeams';
import { cn } from '../../utils/cn';
import { formatInr, formatShortInr } from '../../utils/currency';

export function AdminDashboardPage() {
  const { room, loading: roomLoading } = useAuctionRoom();
  const { teams, loading: teamsLoading } = useTeams();
  const { players, loading: playersLoading } = usePlayers();
  const { sets, loading: setsLoading } = useSets();
  const { bids, loading: bidsLoading } = useBids(15);

  const currentPlayerId = room?.currentPlayerId ?? null;
  const currentSetId = room?.currentSetId ?? null;

  const stats = useMemo(() => {
    const soldPlayers = players.filter((p) => p.status === 'sold').length;
    const unsoldPlayers = players.filter((p) => p.status === 'unsold').length;
    const availablePlayers = players.filter(
      (p) => p.status === 'available' || p.status === 'live'
    ).length;
    const completedSets = sets.filter((s) => s.status === 'completed').length;
    const totalSpentRupees = teams.reduce(
      (sum, t) => sum + (t.initialPurseInRupees - t.remainingPurseInRupees),
      0
    );
    const activeSet = currentSetId
      ? sets.find((s) => s.setId === currentSetId) ?? null
      : null;
    const currentPlayer = currentPlayerId
      ? players.find((p) => p.playerId === currentPlayerId) ?? null
      : null;

    return {
      totalPlayers: players.length,
      totalTeams: teams.length,
      soldPlayers,
      unsoldPlayers,
      availablePlayers,
      completedSets,
      totalSets: sets.length,
      totalSpentRupees,
      activeSet,
      currentPlayer,
    };
  }, [players, teams, sets, currentSetId, currentPlayerId]);

  const teamMap = useMemo(
    () => new Map(teams.map((t) => [t.teamId, t])),
    [teams]
  );

  if (roomLoading || teamsLoading || playersLoading || setsLoading || bidsLoading) {
    return <LoadingScreen label="Syncing Firestore Admin Telemetry..." />;
  }

  const needsSeed = teams.length === 0 || players.length === 0;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
            Private Admin Command Center
          </p>
          <h1 className="font-display text-3xl uppercase tracking-wide text-white mt-1">
            Auction Room Overview
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Live metrics aggregated directly from Cloud Firestore.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {needsSeed && (
            <Link
              to="/admin/import"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F5C451] font-bold text-xs uppercase tracking-wider hover:bg-[#D4AF37]/25 transition"
            >
              <Database className="w-4 h-4" />
              Import 400 Players
            </Link>
          )}
          <Link
            to="/admin/auction"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5C451] text-[#090A0D] font-bold text-xs uppercase tracking-wider hover:brightness-110 transition"
          >
            <Gavel className="w-4 h-4" />
            Open Live Auction
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
        <div className="charcoal-surface rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Total Players</span>
            <Users className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {stats.totalPlayers}
          </div>
        </div>

        <div className="charcoal-surface rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Total Teams</span>
            <Shield className="w-4 h-4 text-[#F5C451]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#F5C451] tabular-nums">
            {stats.totalTeams}
          </div>
        </div>

        <div className="charcoal-surface rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Sold Players</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-mono text-2xl font-bold text-emerald-300 tabular-nums">
            {stats.soldPlayers}
          </div>
        </div>

        <div className="charcoal-surface rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Unsold Players</span>
            <XCircle className="w-4 h-4 text-rose-400" />
          </div>
          <div className="font-mono text-2xl font-bold text-rose-300 tabular-nums">
            {stats.unsoldPlayers}
          </div>
        </div>

        <div className="charcoal-surface rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Available Players</span>
            <UserCheck className="w-4 h-4 text-sky-400" />
          </div>
          <div className="font-mono text-2xl font-bold text-sky-300 tabular-nums">
            {stats.availablePlayers}
          </div>
        </div>

        <div className="charcoal-surface rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Completed Sets</span>
            <Layers className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {stats.completedSets}
            <span className="text-xs text-zinc-500"> / {stats.totalSets}</span>
          </div>
        </div>

        <div className="charcoal-surface rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Current Auction Set</span>
            <Radio className="w-4 h-4 text-amber-400" />
          </div>
          <div className="font-mono text-xl font-bold text-[#F5C451] truncate">
            {stats.activeSet ? stats.activeSet.setId : room?.currentSetId || '—'}
          </div>
          <div className="text-[11px] text-zinc-500 truncate">
            {stats.activeSet ? stats.activeSet.name : 'No active set'}
          </div>
        </div>

        <div className="charcoal-surface rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Current Player</span>
            <Gavel className="w-4 h-4 text-[#F5C451]" />
          </div>
          <div className="text-base font-bold text-white truncate">
            {stats.currentPlayer ? stats.currentPlayer.name : 'Stage Idle'}
          </div>
          <div className="text-[11px] font-mono text-zinc-400 truncate">
            {stats.currentPlayer
              ? `${stats.currentPlayer.role} • ${formatInr(room?.currentBidInRupees ?? stats.currentPlayer.basePriceInRupees)}`
              : 'Select a lot in Live Auction'}
          </div>
        </div>

        <div className="charcoal-surface gold-border-glow rounded-xl p-4 space-y-1 xl:col-span-2">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Total Money Spent Across All Teams</span>
            <TrendingUp className="w-4 h-4 text-[#F5C451]" />
          </div>
          <div className="font-mono text-2xl font-bold gold-gradient-text tabular-nums">
            {formatInr(stats.totalSpentRupees)}
          </div>
          <div className="text-[11px] text-zinc-400 font-mono">
            Remaining Room Purse:{' '}
            {formatInr(
              teams.reduce((s, t) => s + t.remainingPurseInRupees, 0)
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl uppercase tracking-wider text-white">
              Franchise Overview (All 10 Teams)
            </h2>
            <p className="text-xs text-zinc-400">
              Live Firestore squad slots, purse spend, and overseas compliance.
            </p>
          </div>
          <Link
            to="/admin/squads"
            className="text-xs font-medium text-[#F5C451] hover:underline"
          >
            Inspect Team Squads →
          </Link>
        </div>

        {teams.length === 0 ? (
          <div className="charcoal-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
            No teams in Firestore yet. Import the official STROOM dataset from{' '}
            <Link to="/admin/import" className="text-[#F5C451] underline">
              Data Import
            </Link>
            .
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
            {teams.map((team) => {
              const totalSpent =
                team.initialPurseInRupees - team.remainingPurseInRupees;
              const remainingSlots = Math.max(
                0,
                team.maxSquadSize - team.playersCount
              );

              return (
                <Link
                  key={team.teamId}
                  to={`/admin/squads?team=${team.teamId}`}
                  className="charcoal-surface rounded-2xl p-4 space-y-3.5 hover:border-[#D4AF37]/50 transition group relative overflow-hidden"
                >
                  <div
                    className="absolute inset-x-0 top-0 h-1"
                    style={{ backgroundColor: team.primaryColor }}
                  />

                  <div className="flex items-center gap-3">
                    <TeamLogo
                      teamId={team.teamId}
                      src={team.logoPath}
                      fallbackSrc={team.fallbackLogoPath}
                      alt={team.teamName}
                      size="sm"
                      className="group-hover:scale-105 transition-transform"
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-[#D4AF37]">
                        {team.shortCode}
                      </div>
                      <div className="font-display text-lg uppercase tracking-wide text-white truncate">
                        {team.teamName}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-[#0B0D12] p-2">
                      <div className="text-[10px] text-zinc-500">Purchased</div>
                      <div className="font-mono font-bold text-white tabular-nums">
                        {team.playersCount}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#0B0D12] p-2">
                      <div className="text-[10px] text-zinc-500">Slots Left</div>
                      <div className="font-mono font-bold text-zinc-200 tabular-nums">
                        {remainingSlots}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#0B0D12] p-2">
                      <div className="text-[10px] text-zinc-500">Total Spent</div>
                      <div className="font-mono font-bold text-emerald-300 tabular-nums">
                        {formatShortInr(totalSpent)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#0B0D12] p-2">
                      <div className="text-[10px] text-zinc-500">Purse Left</div>
                      <div className="font-mono font-bold text-[#F5C451] tabular-nums">
                        {formatShortInr(team.remainingPurseInRupees)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-white/5 text-zinc-400">
                    <span>Overseas</span>
                    <span className="text-sky-300 font-semibold tabular-nums">
                      {team.overseasPlayersCount} / {team.maxOverseas}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <div className="charcoal-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#F5C451]" />
            <h2 className="font-display text-lg uppercase tracking-wider text-white">
              Recent Auction Activity
            </h2>
          </div>
          <Link
            to="/admin/history"
            className="text-xs font-medium text-[#F5C451] hover:underline"
          >
            Full History & Audit Logs →
          </Link>
        </div>

        {bids.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-500">
            No auction bids or hammer events recorded in Firestore yet.
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {bids.map((bid) => {
              const bidTeam = bid.teamId ? teamMap.get(bid.teamId) : undefined;
              const isSold = bid.type === 'hammer_sold';
              const isUnsold = bid.type === 'hammer_unsold';
              const isUndo = bid.type === 'undo';

              return (
                <div
                  key={bid.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {bidTeam ? (
                      <TeamLogo
                        teamId={bidTeam.teamId}
                        src={bidTeam.logoPath}
                        fallbackSrc={bidTeam.fallbackLogoPath}
                        alt={bidTeam.teamName}
                        size="xs"
                      />
                    ) : (
                      <span className="w-7 h-7 rounded-md bg-zinc-800 border border-white/10 flex items-center justify-center font-mono text-[10px] text-zinc-400">
                        —
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white truncate">
                          {bid.playerName}
                        </span>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider',
                            isSold
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : isUnsold
                                ? 'bg-rose-500/20 text-rose-300'
                                : isUndo
                                  ? 'bg-zinc-800 text-zinc-400'
                                  : 'bg-[#D4AF37]/15 text-[#F5C451]'
                          )}
                        >
                          {bid.type.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 font-mono">
                        Set {bid.setId}
                        {bid.teamCode ? ` • ${bid.teamCode}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="text-right font-mono">
                    <div className="font-bold text-white tabular-nums">
                      {isUnsold
                        ? 'UNSOLD'
                        : bid.amountInRupees > 0
                          ? formatInr(bid.amountInRupees)
                          : '—'}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {new Date(bid.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
