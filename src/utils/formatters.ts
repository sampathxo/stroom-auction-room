import type { PlayerRole, PlayerStatus, PointGrade } from '../types';

const COUNTRY_CODES: Record<string, string> = {
  India: 'IND',
  Australia: 'AUS',
  'South Africa': 'RSA',
  'Sri Lanka': 'SL',
  'West Indies': 'WI',
  'New Zealand': 'NZ',
  England: 'ENG',
  Afghanistan: 'AFG',
  Bangladesh: 'BAN',
  Zimbabwe: 'ZIM',
};

export function getCountryCode(country: string): string {
  return COUNTRY_CODES[country] ?? country.slice(0, 3).toUpperCase();
}

export function getRoleBadgeClasses(role: PlayerRole): string {
  switch (role) {
    case 'Batsman':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'Bowler':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'All-Rounder':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'Wicketkeeper':
      return 'bg-purple-500/15 text-purple-300 border-purple-500/30';
  }
}

export function getPointsBadgeClasses(points: PointGrade): string {
  if (points >= 9.5) {
    return 'bg-gradient-to-br from-[#F5C451] to-[#B8860B] text-[#090A0D] font-bold shadow-sm shadow-[#D4AF37]/30';
  }
  if (points >= 8.5) {
    return 'bg-[#D4AF37]/20 text-[#F5C451] border border-[#D4AF37]/45 font-semibold';
  }
  if (points >= 7.5) {
    return 'bg-zinc-700/60 text-zinc-100 border border-zinc-500/40 font-semibold';
  }
  return 'bg-zinc-800/80 text-zinc-300 border border-zinc-700 font-medium';
}

export function getStatusBadgeClasses(status: PlayerStatus): string {
  switch (status) {
    case 'live':
      return 'bg-amber-500/20 text-amber-300 border-amber-400/50';
    case 'sold':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
    case 'unsold':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/40';
    case 'withdrawn':
      return 'bg-zinc-900 text-zinc-400 border-zinc-700 line-through';
    case 'available':
      return 'bg-zinc-800/80 text-zinc-300 border-zinc-700';
  }
}
