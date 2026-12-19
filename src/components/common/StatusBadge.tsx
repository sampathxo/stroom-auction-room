import { Star } from 'lucide-react';
import type { PlayerRole, PlayerStatus, PointGrade } from '../../types';
import { cn } from '../../utils/cn';
import {
  getPointsBadgeClasses,
  getRoleBadgeClasses,
  getStatusBadgeClasses,
} from '../../utils/formatters';

export function PointsBadge({ points }: { points: PointGrade }) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center min-w-[2.4rem] px-2 py-0.5 rounded-md text-xs font-mono tabular-nums',
        getPointsBadgeClasses(points)
      )}
    >
      {points}
    </span>
  );
}

export function RoleBadge({ role }: { role: PlayerRole }) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border',
        getRoleBadgeClasses(role)
      )}
    >
      {role}
    </span>
  );
}

export function PlayerStatusBadge({ status }: { status: PlayerStatus }) {
  const labelMap: Record<PlayerStatus, string> = {
    available: 'Available',
    live: 'On Stage',
    sold: 'Sold',
    unsold: 'Unsold',
    withdrawn: 'Withdrawn',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border',
        getStatusBadgeClasses(status)
      )}
    >
      {status === 'live' && (
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-live-dot" />
      )}
      {labelMap[status]}
    </span>
  );
}

export function DeccanLegendBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      title="Pinned Deccan Chargers Early-IPL Legend"
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-[#F5C451] text-[11px] font-semibold"
    >
      <Star className="w-3 h-3 fill-[#F5C451]" />
      {!compact && <span>Deccan Legend</span>}
    </span>
  );
}
