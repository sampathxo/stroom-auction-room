import { useMemo, useState } from 'react';
import { Clock, Search, ShieldAlert } from 'lucide-react';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { TeamLogo } from '../../components/common/TeamLogo';
import { useAuditLogs } from '../../hooks/useAuditLogs';
import { useBids } from '../../hooks/useBids';
import { useTeams } from '../../hooks/useTeams';
import type { AuctionHistoryEventType } from '../../types';
import { cn } from '../../utils/cn';
import { formatInr } from '../../utils/currency';

export function AdminHistoryPage() {
  const { bids, loading: bidsLoading } = useBids(250);
  const { logs, loading: logsLoading } = useAuditLogs(150);
  const { teams, loading: teamsLoading } = useTeams();

  const [viewMode, setViewMode] = useState<'history' | 'audit'>('history');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<AuctionHistoryEventType | 'ALL'>('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');

  const teamMap = useMemo(
    () => new Map(teams.map((t) => [t.teamId, t])),
    [teams]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bids.filter((b) => {
      if (typeFilter !== 'ALL' && b.type !== typeFilter) return false;
      if (teamFilter !== 'ALL' && b.teamId !== teamFilter) return false;
      if (
        q &&
        !b.playerName.toLowerCase().includes(q) &&
        !b.setId.toLowerCase().includes(q) &&
        !(b.teamCode ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [bids, typeFilter, teamFilter, search]);

  if (bidsLoading || logsLoading || teamsLoading) {
    return <LoadingScreen label="Loading Auction History & Private Audit Logs..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
            Immutable Firestore Ledger
          </p>
          <h1 className="font-display text-3xl uppercase tracking-wide text-white mt-1">
            Auction History & Admin Audit Logs
          </h1>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setViewMode('history')}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer',
              viewMode === 'history'
                ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#F5C451]'
                : 'bg-[#0B0D12] border-white/10 text-zinc-400 hover:text-white'
            )}
          >
            Auction History ({bids.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('audit')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer',
              viewMode === 'audit'
                ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#F5C451]'
                : 'bg-[#0B0D12] border-white/10 text-zinc-400 hover:text-white'
            )}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Private Audit Logs ({logs.length})
          </button>
        </div>
      </div>

      {viewMode === 'history' ? (
        <>
          <div className="charcoal-surface rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player, set, team..."
                className="w-full pl-10 pr-3 py-2 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as AuctionHistoryEventType | 'ALL')
              }
              className="px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="ALL">All Event Types</option>
              <option value="opening">Opening Bid</option>
              <option value="increment">Increment Bid</option>
              <option value="hammer_sold">Hammer SOLD</option>
              <option value="hammer_unsold">Hammer UNSOLD</option>
              <option value="withdrawn">Withdrawn</option>
              <option value="sale_reversed">Sale Reversed (Correction)</option>
              <option value="set_started">Set Started</option>
              <option value="set_reopened">Set Reopened</option>
              <option value="auction_paused">Auction Paused</option>
              <option value="auction_resumed">Auction Resumed</option>
              <option value="undo">Undo Bid</option>
            </select>

            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0B0D12] border border-white/10 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="ALL">All 10 Franchises</option>
              {teams.map((t) => (
                <option key={t.teamId} value={t.teamId}>
                  {t.teamName} ({t.shortCode})
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <div className="charcoal-surface rounded-2xl p-10 text-center text-sm text-zinc-400 flex flex-col items-center gap-2">
              <Clock className="w-6 h-6 text-zinc-500" />
              No auction history events match the current filter.
            </div>
          ) : (
            <div className="charcoal-surface rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-black/30 text-[11px] uppercase tracking-wider text-zinc-400">
                      <th className="py-3 px-4">Time</th>
                      <th className="py-3 px-4">Player</th>
                      <th className="py-3 px-4">Set</th>
                      <th className="py-3 px-4">Franchise</th>
                      <th className="py-3 px-4">Event</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filtered.map((b) => {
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
            </div>
          )}
        </>
      ) : (
        <div className="charcoal-surface rounded-2xl overflow-hidden">
          {logs.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-400">
              No private admin audit logs recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-black/30 text-[11px] uppercase tracking-wider text-zinc-400">
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Summary</th>
                    <th className="py-3 px-4">Target</th>
                    <th className="py-3 px-4">Admin UID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.03]">
                      <td className="py-3 px-4 font-mono text-zinc-400 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[#F5C451] font-mono text-[10px] font-bold">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-zinc-200">{log.summary}</td>
                      <td className="py-3 px-4 font-mono text-zinc-400">
                        {log.targetId}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-zinc-500">
                        {log.actorUid}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
