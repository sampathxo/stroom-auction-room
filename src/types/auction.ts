import type { PlayerTier } from './player';

export type AuctionStatus = 'idle' | 'live' | 'paused' | 'sold' | 'unsold' | 'completed';

export type AuctionSetStatus = 'pending' | 'active' | 'completed';

export interface AuctionSet {
  setId: string;
  code: string;
  name: string;
  subtitle: string;
  tier: PlayerTier;
  order: number;
  totalPlayers: number;
  indCount: number;
  osCount: number;
  avgPoints: number;
  status: AuctionSetStatus;
}

export interface AuctionSettings {
  currentSetId: string | null;
  currentPlayerId: string | null;
  auctionStatus: AuctionStatus;
  auctionStartedAt: string | null;
  lastUpdatedAt: string | null;
  currentBidInRupees: number;
  currentLeadingTeamId: string | null;
  currentLeadingTeamCode: string | null;
  bidCount: number;
  announcement: string;
  roundName: string;
  updatedByUid: string | null;
}
