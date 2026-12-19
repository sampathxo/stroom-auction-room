import type { ReactNode } from 'react';
import type { Player } from '../../types';
import { formatInr } from '../../utils/currency';
import { getCountryCode } from '../../utils/formatters';
import {
  DeccanLegendBadge,
  PlayerStatusBadge,
  PointsBadge,
  RoleBadge,
} from '../common/StatusBadge';

interface PlayerTableProps {
  players: Player[];
  renderActions?: (player: Player) => ReactNode;
}

export function PlayerTable({ players, renderActions }: PlayerTableProps) {
  if (players.length === 0) {
    return (
      <div className="charcoal-surface rounded-2xl p-10 text-center text-sm text-zinc-400">
        No players match the current filters.
      </div>
    );
  }

  return (
    <div className="charcoal-surface rounded-2xl overflow-hidden">
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-white/10 bg-black/30 text-[11px] uppercase tracking-wider text-zinc-400">
              <th className="py-3 px-4 font-semibold">#</th>
              <th className="py-3 px-4 font-semibold">Player</th>
              <th className="py-3 px-4 font-semibold">Set</th>
              <th className="py-3 px-4 font-semibold">Pts</th>
              <th className="py-3 px-4 font-semibold">Role</th>
              <th className="py-3 px-4 font-semibold">Country</th>
              <th className="py-3 px-4 font-semibold">Base Price</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold">Sold To / Price</th>
              {renderActions && (
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 text-sm">
            {players.map((p) => (
              <tr
                key={p.playerId}
                className="hover:bg-white/[0.03] transition-colors"
              >
                <td className="py-3 px-4 font-mono text-xs text-zinc-500 tabular-nums">
                  {p.globalIndex}
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-white">{p.name}</span>
                    {p.isPinnedDeccanLegend && <DeccanLegendBadge compact />}
                  </div>
                  <div className="text-[11px] text-zinc-500 font-mono">
                    {p.matches} mat • {p.span}
                  </div>
                </td>
                <td className="py-3 px-4">
                  <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-xs text-[#F5C451]">
                    {p.setId}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <PointsBadge points={p.points} />
                </td>
                <td className="py-3 px-4">
                  <RoleBadge role={p.role} />
                </td>
                <td className="py-3 px-4 text-xs text-zinc-300">
                  {p.country}
                  {p.nationalityType === 'Overseas' && (
                    <span className="ml-1.5 text-[10px] text-sky-400 font-mono">
                      OS
                    </span>
                  )}
                </td>
                <td className="py-3 px-4 font-mono text-xs text-zinc-200 tabular-nums">
                  {p.basePriceDisplay || formatInr(p.basePriceInRupees)}
                </td>
                <td className="py-3 px-4">
                  <PlayerStatusBadge status={p.status} />
                </td>
                <td className="py-3 px-4 font-mono text-xs tabular-nums">
                  {p.status === 'sold' && p.soldTeamCode && p.soldPriceInRupees ? (
                    <span className="text-emerald-300 font-semibold">
                      {p.soldTeamCode} • {formatInr(p.soldPriceInRupees)}
                    </span>
                  ) : (
                    <span className="text-zinc-600">—</span>
                  )}
                </td>
                {renderActions && (
                  <td className="py-3 px-4 text-right">{renderActions(p)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden divide-y divide-white/10">
        {players.map((p) => (
          <div key={p.playerId} className="p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] text-zinc-500">
                    #{p.globalIndex}
                  </span>
                  <span className="font-semibold text-white">{p.name}</span>
                  {p.isPinnedDeccanLegend && <DeccanLegendBadge compact />}
                </div>
                <div className="text-xs text-zinc-400 mt-0.5">
                  {p.setId} • {getCountryCode(p.country)} • {p.matches} mat ({p.span})
                </div>
              </div>
              <PointsBadge points={p.points} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RoleBadge role={p.role} />
                <PlayerStatusBadge status={p.status} />
              </div>
              <div className="font-mono text-xs text-[#F5C451] tabular-nums">
                {p.status === 'sold' && p.soldTeamCode && p.soldPriceInRupees
                  ? `${p.soldTeamCode} @ ${formatInr(p.soldPriceInRupees)}`
                  : `Base ${p.basePriceDisplay || formatInr(p.basePriceInRupees)}`}
              </div>
            </div>

            {renderActions && <div className="pt-1">{renderActions(p)}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
