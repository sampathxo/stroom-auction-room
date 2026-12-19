import type { PlayerRole } from './player';

export type RoleCounts = Record<PlayerRole, number>;

export type OfficialTeamId =
  | 'hyderabad'
  | 'chennai'
  | 'bengaluru'
  | 'kolkata'
  | 'mumbai'
  | 'lucknow'
  | 'rajasthan'
  | 'delhi'
  | 'punjab'
  | 'gujarat';

export interface Team {
  teamId: OfficialTeamId | string;
  order: number;
  teamName: string;
  shortCode: string;
  city: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  logoPath: string;
  fallbackLogoPath: string;
  initialPurseInRupees: number;
  remainingPurseInRupees: number;
  playersCount: number;
  overseasPlayersCount: number;
  roleCounts: RoleCounts;
  minSquadSize: number;
  maxSquadSize: number;
  maxOverseas: number;
  lastTransactionPlayerId?: string | null;
  lastTransactionType?: 'init' | 'sale' | 'reversal' | null;
  lastAuditLogId?: string | null;
}

export interface BidEligibilityResult {
  allowed: boolean;
  reason?: string;
  warning?: string;
  maxAllowedBidRupees: number;
}
