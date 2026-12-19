export type PlayerRole = 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export type PlayerTier = 'Capped' | 'Uncapped';

export type PlayerStatus = 'available' | 'live' | 'sold' | 'unsold' | 'withdrawn';

export type NationalityType = 'Indian' | 'Overseas';

export type PointGrade = 10 | 9.5 | 9 | 8.5 | 8 | 7.5 | 7 | 6;

export interface Player {
  playerId: string;
  name: string;
  points: PointGrade;
  role: PlayerRole;
  country: string;
  nationalityType: NationalityType;
  basePriceInRupees: number;
  basePriceDisplay: string;
  setId: string;
  setOrder: number;
  setName: string;
  tier: PlayerTier;
  globalIndex: number;
  matches: number;
  span: string;
  isPinnedDeccanLegend: boolean;
  status: PlayerStatus;
  soldTeamId: string | null;
  soldTeamCode: string | null;
  soldPriceInRupees: number | null;
  soldAt: string | null;
  soldByUid?: string | null;
  lastHistoryEventId?: string | null;
  lastAuditLogId?: string | null;
}

export interface CatalogueSeedPlayer {
  id: string;
  globalIndex: number;
  serialInSet: number;
  setCode: string;
  setName: string;
  tier: PlayerTier;
  name: string;
  points: PointGrade;
  role: PlayerRole;
  country: string;
  nationalityClass: NationalityType;
  isOverseas: boolean;
  basePriceDisplay: string;
  basePriceInr: number;
  basePriceLakhs: number;
  matches: number;
  span: string;
  isPinnedDeccanLegend: boolean;
}
