import { useMemo } from 'react';
import { BarChart3, Download, FileSpreadsheet } from 'lucide-react';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { TeamLogo } from '../../components/common/TeamLogo';
import { usePlayers } from '../../hooks/usePlayers';
import { useSets } from '../../hooks/useSets';
import { useTeams } from '../../hooks/useTeams';
import type { PlayerRole } from '../../types';
import { formatInr } from '../../utils/currency';

function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminReportsPage() {
  const { teams, loading: teamsLoading } = useTeams();
  const { players, loading: playersLoading } = usePlayers();
  const { sets, loading: setsLoading } = useSets();

  const analytics = useMemo(() => {
    const sold = players.filter((p) => p.status === 'sold');
    const topBuys = [...sold]
      .sort((a, b) => (b.soldPriceInRupees ?? 0) - (a.soldPriceInRupees ?? 0))
      .slice(0, 10);

    const roleBreakdown: Record<
      PlayerRole,
      { sold: number; spendRupees: number }
    > = {
      Batsman: { sold: 0, spendRupees: 0 },
      Bowler: { sold: 0, spendRupees: 0 },
      'All-Rounder': { sold: 0, spendRupees: 0 },
      Wicketkeeper: { sold: 0, spendRupees: 0 },
    };

    let indianSpend = 0;
    let overseasSpend = 0;
    let indianCount = 0;
    let overseasCount = 0;

    for (const p of sold) {
      const price = p.soldPriceInRupees ?? 0;
      roleBreakdown[p.role].sold += 1;
      roleBreakdown[p.role].spendRupees += price;
      if (p.nationalityType === 'Overseas') {
        overseasCount += 1;
        overseasSpend += price;
      } else {
        indianCount += 1;
        indianSpend += price;
      }
    }

    return {
      soldCount: sold.length,
      topBuys,
      roleBreakdown,
      indianSpend,
      overseasSpend,
      indianCount,
      overseasCount,
    };
  }, [players]);

  function handleExportAuctionCsv(): void {
    const headers = [
      'globalIndex',
      'playerId',
      'name',
      'setId',
      'role',
      'country',
      'points',
      'basePriceDisplay',
      'basePriceInRupees',
      'status',
      'soldTeamId',
      'soldPriceInRupees',
    ] as const;
    const rows = [
      headers.join(','),
      ...players.map((p) =>
        headers
          .map((h) => {
            const val = String(p[h] ?? '');
            return /[",\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;
          })
          .join(',')
      ),
    ];
    downloadFile(
      'stroom_live_auction_results.csv',
      `\uFEFF${rows.join('\n')}`,
      'text/csv;charset=utf-8'
    );
  }

  function handleExportSnapshotJson(): void {
    downloadFile(
      'stroom_live_snapshot.json',
      JSON.stringify({ teams, sets, players }, null, 2),
      'application/json'
    );
  }

  if (teamsLoading || playersLoading || setsLoading) {
    return <LoadingScreen label="Generating Live Firestore Reports..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-[#D4AF37] font-semibold">
            Live Firestore Analytics
          </p>
          <h1 className="font-display text-3xl uppercase tracking-wide text-white mt-1">
            Auction Reports & Exports
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportAuctionCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#11131A] border border-white/10 text-xs font-semibold text-zinc-200 hover:border-[#D4AF37] cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            Export Results CSV
          </button>
          <button
            type="button"
            onClick={handleExportSnapshotJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#11131A] border border-white/10 text-xs font-semibold text-zinc-200 hover:border-[#D4AF37] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#F5C451]" />
            Export Full JSON
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="charcoal-surface rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#F5C451]" />
            <h2 className="font-display text-lg uppercase tracking-wider text-white">
              Spend by Playing Role
            </h2>
          </div>
          <div className="space-y-3">
            {(
              Object.entries(analytics.roleBreakdown) as Array<
                [PlayerRole, { sold: number; spendRupees: number }]
              >
            ).map(([role, data]) => (
              <div
                key={role}
                className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#0B0D12] border border-white/5 text-xs"
              >
                <div>
                  <div className="font-semibold text-white">{role}</div>
                  <div className="text-zinc-500">{data.sold} sold</div>
                </div>
                <div className="font-mono font-bold text-[#F5C451] tabular-nums">
                  {formatInr(data.spendRupees)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="charcoal-surface rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg uppercase tracking-wider text-white">
            Indian vs Overseas Spend
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-4 space-y-1">
              <div className="text-xs text-zinc-400">Indian Signed</div>
              <div className="font-mono text-2xl font-bold text-emerald-300">
                {analytics.indianCount}
              </div>
              <div className="font-mono text-xs text-zinc-300">
                {formatInr(analytics.indianSpend)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B0D12] border border-white/10 p-4 space-y-1">
              <div className="text-xs text-zinc-400">Overseas Signed</div>
              <div className="font-mono text-2xl font-bold text-sky-300">
                {analytics.overseasCount}
              </div>
              <div className="font-mono text-xs text-zinc-300">
                {formatInr(analytics.overseasSpend)}
              </div>
            </div>
          </div>

          <h3 className="font-display text-sm uppercase tracking-wider text-[#D4AF37] pt-2">
            Team Purse Leaderboard
          </h3>
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {[...teams]
              .sort((a, b) => b.remainingPurseInRupees - a.remainingPurseInRupees)
              .map((team) => (
                <div
                  key={team.teamId}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0B0D12] text-xs"
                >
                  <div className="flex items-center gap-2">
                    <TeamLogo
                      teamId={team.teamId}
                      src={team.logoPath}
                      fallbackSrc={team.fallbackLogoPath}
                      alt={team.teamName}
                      size="xs"
                    />
                    <span className="font-medium text-white">{team.teamName}</span>
                  </div>
                  <span className="font-mono text-[#F5C451] tabular-nums">
                    {formatInr(team.remainingPurseInRupees)} left
                  </span>
                </div>
              ))}
          </div>
        </div>
      </div>

      <div className="charcoal-surface rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-lg uppercase tracking-wider text-white">
          Top 10 Highest Buys
        </h2>
        {analytics.topBuys.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No players sold yet. Top signings will appear here automatically.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {analytics.topBuys.map((p, idx) => (
              <div
                key={p.playerId}
                className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#0B0D12] border border-white/10 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono font-bold text-[#D4AF37]">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      {p.name}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {p.role} • {p.soldTeamCode}
                    </div>
                  </div>
                </div>
                <div className="font-mono font-bold text-emerald-300 tabular-nums">
                  {formatInr(p.soldPriceInRupees ?? 0)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
