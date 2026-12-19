import { useMemo } from 'react';
import {
  CheckCircle2,
  Gavel,
  Layers,
  Radio,
  Users,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { BidTicker } from '../../components/auction/BidTicker';
import { LiveStageCard } from '../../components/auction/LiveStageCard';
import { SetProgressTracker } from '../../components/auction/SetProgressTracker';
import { FirebaseConfigNotice } from '../../components/common/FirebaseConfigNotice';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { PointsBadge, RoleBadge } from '../../components/common/StatusBadge';
import { TeamLogo } from '../../components/common/TeamLogo';
import { isFirebaseConfigured } from '../../firebase/config';
import { useAuctionRoom } from '../../hooks/useAuctionRoom';
import { useBids } from '../../hooks/useBids';
import { usePlayers } from '../../hooks/usePlayers';
import { useSets } from '../../hooks/useSets';
import { useTeams } from '../../hooks/useTeams';
import { cn } from '../../utils/cn';
import { formatInr, formatShortInr } from '../../utils/currency';

export function LiveAuctionPage() {
  const { room, loading: roomLoading, error: roomError } = useAuctionRoom();
  const { teams, loading: teamsLoading } = useTeams();
  const { players, loading: playersLoading } = usePlayers();
  const { sets } = useSets();
  const { bids } = useBids(30);

  const currentPlayerId = room?.currentPlayerId ?? null;
  const currentLeadingTeamId = room?.currentLeadingTeamId ?? null;
  const currentSetId = room?.currentSetId ?? null;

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

  const metrics = useMemo(() => {
    const sold = players.filter((p) => p.status === 'sold').length;
    const unsold = players.filter((p) => p.status === 'unsold').length;
    const withdrawn = players.filter((p) => p.status === 'withdrawn').length;
    const remaining = players.filter(
      (p) => p.status === 'available' || p.status === 'live'
    ).length;
    const resolved = sold + unsold + withdrawn;
    const progressPct =
      players.length > 0 ? Math.round((resolved / players.length) * 100) : 0;

    return {
      total: players.length,
      sold,
      unsold,
      remaining,
      resolved,
      progressPct,
    };
  }, [players]);

  const activeSet = useMemo(() => {
    if (currentSetId) {
      return sets.find((s) => s.setId === currentSetId) ?? null;
    }
    return sets.find((s) => s.status === 'active') ?? sets[0] ?? null;
  }, [sets, currentSetId]);

  const upcomingInCurrentSet = useMemo(() => {
    const id = activeSet?.setId;
    if (!id) return [];
    return players
      .filter((p) => p.setId === id && p.status === 'available')
      .slice(0, 6);
  }, [players, activeSet]);

  if (!isFirebaseConfigured) {
    return <FirebaseConfigNotice />;
  }

  if (roomLoading || teamsLoading || playersLoading) {
    return <LoadingScreen label="Connecting to Live STROOM Auction Room..." />;
  }

  if (roomError) {
    return (
      <div className="charcoal-surface rounded-2xl p-6 border border-rose-500/40 text-rose-200 text-sm">
        Failed to sync live auction room from Firestore: {roomError}
      </div>
    );
  }

  if (teams.length === 0 && players.length === 0) {
    return (
      <div className="charcoal-surface gold-border-glow rounded-2xl p-8 sm:p-12 text-center space-y-4">
        <p className="text-xs uppercase tracking-[0.25em] text-[#D4AF37] font-semibold">
          STROOM – THE AUCTION ROOM
        </p>
        <h1 className="font-display text-3xl uppercase tracking-wide text-white">
          Auction Room Initializing
        </h1>
        <p className="text-sm text-zinc-400 max-w-lg mx-auto">
          The live Firestore database is connected and waiting for the auction
          administrator to import the official 400-player catalogue and 10
          franchises.
        </p>
      </div>
    );
  }

  const roomStatusLabel = (room?.auctionStatus ?? 'idle').toUpperCase();
  const isLive = room?.auctionStatus === 'live';

  return (
    <div className="space-y-7">
      <section className="charcoal-surface gold-border-glow rounded-2xl p-5 sm:p-7 space-y-5 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(212,175,55,0.12),transparent_55%)] pointer-events-none" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#D4AF37] font-semibold">
              Strangers Room Official Mega Auction • Read-Only Live Portal
            </p>
            <h1 className="font-crest text-2xl sm:text-4xl font-bold tracking-wider gold-gradient-text">
              STROOM – THE AUCTION ROOM
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={cn(
                'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest border',
                isLive
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                  : room?.auctionStatus === 'paused'
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-[#171A21] border-[#D4AF37]/35 text-[#F5C451]'
              )}
            >
              <Radio className={cn('w-3.5 h-3.5', isLive && 'animate-live-dot')} />
              Status: {roomStatusLabel}
            </span>

            <Link
              to="/results"
              className="px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-zinc-200 hover:border-[#D4AF37]/50 transition"
            >
              View Live Results →
            </Link>
          </div>
        </div>

        <div className="relative grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-3.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Total Players</span>
              <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
              {metrics.total}
            </div>
          </div>

          <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-3.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Players Sold</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-emerald-300 tabular-nums">
              {metrics.sold}
            </div>
          </div>

          <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-3.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Players Unsold</span>
              <XCircle className="w-3.5 h-3.5 text-rose-400" />
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-rose-300 tabular-nums">
              {metrics.unsold}
            </div>
          </div>

          <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-3.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Remaining</span>
              <Gavel className="w-3.5 h-3.5 text-sky-400" />
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-sky-300 tabular-nums">
              {metrics.remaining}
            </div>
          </div>

          <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-3.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Current Set</span>
              <Layers className="w-3.5 h-3.5 text-[#F5C451]" />
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-[#F5C451] truncate">
              {activeSet?.setId ?? '—'}
            </div>
          </div>

          <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-3.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Progress</span>
              <span className="font-mono text-[11px] text-[#F5C451]">
                {metrics.progressPct}%
              </span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-zinc-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F5C451] transition-all"
                style={{ width: `${metrics.progressPct}%` }}
              />
            </div>
            <div className="mt-1 text-[10px] font-mono text-zinc-500 tabular-nums">
              {metrics.resolved} / {metrics.total} lots
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8">
          <LiveStageCard
            room={room}
            player={currentPlayer}
            leadingTeam={leadingTeam}
          />
        </div>
        <div className="xl:col-span-4">
          <BidTicker bids={bids} />
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg uppercase tracking-wider text-white">
              10 Official STROOM Franchises
            </h2>
            <p className="text-xs text-zinc-400">
              Click any team crest to inspect their live purse and purchased squad.
            </p>
          </div>
          <Link to="/teams" className="text-xs text-[#F5C451] hover:underline">
            Team Directory →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
          {teams.map((team) => {
            const isLeading = team.teamId === room?.currentLeadingTeamId;
            return (
              <Link
                key={team.teamId}
                to={`/teams/${team.teamId}`}
                className={cn(
                  'rounded-xl p-3 border transition flex flex-col items-center text-center gap-2 bg-[#11131A] hover:border-[#D4AF37]/60 group',
                  isLeading
                    ? 'border-[#F5C451] ring-1 ring-[#F5C451]/50 bg-[#1B170C]'
                    : 'border-white/10'
                )}
              >
                <TeamLogo
                  teamId={team.teamId}
                  src={team.logoPath}
                  fallbackSrc={team.fallbackLogoPath}
                  alt={team.teamName}
                  size="md"
                  className="group-hover:scale-105 transition-transform"
                />
                <div className="w-full min-w-0">
                  <div className="font-display text-xs uppercase tracking-wider font-bold text-white truncate">
                    {team.teamName}
                  </div>
                  <div className="font-mono text-[11px] font-bold text-[#F5C451] tabular-nums">
                    {formatShortInr(team.remainingPurseInRupees)}
                  </div>
                  <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
                    {team.playersCount}/{team.maxSquadSize} • OS{' '}
                    {team.overseasPlayersCount}/8
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <SetProgressTracker sets={sets} players={players} room={room} />

      {upcomingInCurrentSet.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm uppercase tracking-[0.2em] text-[#D4AF37]">
              Up Next in Set {upcomingInCurrentSet[0].setId}
            </h3>
            <Link
              to="/players"
              className="text-xs text-zinc-400 hover:text-[#F5C451] transition"
            >
              Browse All 400 Players →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {upcomingInCurrentSet.map((p) => (
              <div
                key={p.playerId}
                className="charcoal-surface rounded-xl p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">
                    {p.name}
                    {p.isPinnedDeccanLegend ? ' ★' : ''}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
                    <RoleBadge role={p.role} />
                    <span>{p.country}</span>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <PointsBadge points={p.points} />
                  <div className="font-mono text-xs text-[#F5C451]">
                    {p.basePriceDisplay || formatInr(p.basePriceInRupees)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
