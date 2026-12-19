import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Users, XCircle } from 'lucide-react';
import { FirebaseConfigNotice } from '../../components/common/FirebaseConfigNotice';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { TeamLogo } from '../../components/common/TeamLogo';
import { CATALOGUE_COUNTRIES } from '../../components/players/playerFilters';
import { PlayerTable } from '../../components/players/PlayerTable';
import { isFirebaseConfigured } from '../../firebase/config';
import { useBids } from '../../hooks/useBids';
import { usePlayers } from '../../hooks/usePlayers';
import { useTeams } from '../../hooks/useTeams';
import type { PlayerRole } from '../../types';
import { cn } from '../../utils/cn';
import { formatInr } from '../../utils/currency';

type ResultsTab = 'sold' | 'unsold' | 'available' | 'history';

export function PublicResultsPage() {
  const { players, loading: playersLoading } = usePlayers();
  const { teams, loading: teamsLoading } = useTeams();
  const { bids, loading: bidsLoading } = useBids(200);

  const [activeTab, setActiveTab] = useState<ResultsTab>('sold');
  const [roleFilter, setRoleFilter] = useState<PlayerRole | 'ALL'>('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');

  const teamMap = useMemo(
    () => new Map(teams.map((t) => [t.teamId, t])),
    [teams]
  );

  const partitioned = useMemo(() => {
    const applyFilters = (list: typeof players) =>
      list.filter((p) => {
        if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
        if (countryFilter !== 'ALL' && p.country !== countryFilter) return false;
        return true;
      });

    const soldAll = players.filter((p) => p.status === 'sold');
    const unsoldAll = players.filter((p) => p.status === 'unsold');
    const availableAll = players.filter(
      (p) => p.status === 'available' || p.status === 'live'
    );

    return {
      soldAll,
      unsoldAll,
      availableAll,
      sold: applyFilters(soldAll),
      unsold: applyFilters(unsoldAll),
      available: applyFilters(availableAll),
    };
  }, [players, roleFilter, countryFilter]);

  if (!isFirebaseConfigured) return <FirebaseConfigNotice />;
  if (playersLoading || teamsLoading || bidsLoading) {
    return <LoadingScreen label="Loading Public Auction Results..." />;
  }

  const tabs: Array<{
    id: ResultsTab;
    label: string;
    count: number;
    icon: typeof CheckCircle2;
  }> = [
    {
      id: 'sold',
      label: 'SOLD Players',
      count: partitioned.soldAll.length,
      icon: CheckCircle2,
    },
    {
      id: 'unsold',
      label: 'UNSOLD Players',
      count: partitioned.unsoldAll.length,
      icon: XCircle,
    },
    {
      id: 'available',
      label: 'AVAILABLE Players',
      count: partitioned.availableAll.length,
      icon: Users,
    },
    {
      id: 'history',
      label: 'Auction History',
      count: bids.length,
      icon: Clock,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
          Real-Time Read-Only Ledger
        </p>
        <h1 className="font-display text-3xl sm:text-4xl uppercase tracking-wide text-white mt-1">
          Public Auction Results & History
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Live Firestore stream of all sold, unsold, available lots, and permanent
          auction history.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'rounded-xl p-4 border text-left transition flex items-center justify-between gap-2 cursor-pointer',
                active
                  ? 'bg-[#1D180B] border-[#F5C451] ring-1 ring-[#F5C451]/50'
                  : 'charcoal-surface hover:border-[#D4AF37]/40'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={cn(
                    'w-4 h-4 shrink-0',
                    active ? 'text-[#F5C451]' : 'text-zinc-400'
                  )}
                />
                <span className="text-xs sm:text-sm font-semibold text-white truncate">
                  {tab.label}
                </span>
              </div>
              <span className="font-mono text-sm font-bold text-[#F5C451] tabular-nums">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {activeTab !== 'history' && (
        <div className="charcoal-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={roleFilter}
              onChange={(e) =>
                setRoleFilter(e.target.value as PlayerRole | 'ALL')
              }
              className="px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="ALL">All Playing Roles</option>
              <option value="Batsman">Batsman</option>
              <option value="Bowler">Bowler</option>
              <option value="All-Rounder">All-Rounder</option>
              <option value="Wicketkeeper">Wicketkeeper</option>
            </select>

            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="ALL">All Countries</option>
              {CATALOGUE_COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs font-mono text-zinc-400">
            Showing {partitioned[activeTab].length} players
          </div>
        </div>
      )}

      {activeTab === 'sold' && <PlayerTable players={partitioned.sold} />}
      {activeTab === 'unsold' && <PlayerTable players={partitioned.unsold} />}
      {activeTab === 'available' && (
        <PlayerTable players={partitioned.available} />
      )}
      {activeTab === 'history' && (
        <div className="charcoal-surface rounded-2xl overflow-hidden">
          {bids.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-400">
              No auction events have been recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-black/30 text-[11px] uppercase tracking-wider text-zinc-400">
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Player</th>
                    <th className="py-3 px-4">Set</th>
                    <th className="py-3 px-4">Franchise</th>
                    <th className="py-3 px-4">Result / Event</th>
                    <th className="py-3 px-4 text-right">Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {bids.map((b) => {
                    const team = b.teamId ? teamMap.get(b.teamId) : undefined;
                    return (
                      <tr key={b.id} className="hover:bg-white/[0.03]">
                        <td className="py-3 px-4 font-mono text-zinc-400 whitespace-nowrap">
                          {new Date(b.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-semibold text-white">
                          {b.playerName}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#F5C451]">
                          {b.setId}
                        </td>
                        <td className="py-3 px-4">
                          {team ? (
                            <div className="flex items-center gap-2">
                              <TeamLogo
                                teamId={team.teamId}
                                src={team.logoPath}
                                fallbackSrc={team.fallbackLogoPath}
                                alt={team.teamName}
                                size="xs"
                              />
                              <span className="text-zinc-200 font-medium">
                                {team.teamName}
                              </span>
                            </div>
                          ) : (
                            <span className="text-zinc-500">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider',
                              b.type === 'hammer_sold'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : b.type === 'hammer_unsold'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : b.type === 'sale_reversed'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : b.type === 'withdrawn' || b.type === 'undo'
                                      ? 'bg-zinc-800 text-zinc-400'
                                      : 'bg-[#D4AF37]/15 text-[#F5C451]'
                            )}
                          >
                            {b.type.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-white tabular-nums">
                          {b.type === 'hammer_unsold'
                            ? 'UNSOLD'
                            : b.amountInRupees > 0
                              ? formatInr(b.amountInRupees)
                              : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
