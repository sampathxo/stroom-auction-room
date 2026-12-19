import type { PlayerRole, PlayerStatus } from '../../types';

export const CATALOGUE_COUNTRIES = [
  'India',
  'Australia',
  'South Africa',
  'Sri Lanka',
  'West Indies',
  'New Zealand',
  'England',
  'Afghanistan',
  'Bangladesh',
  'Zimbabwe',
] as const;

export interface PlayerFilters {
  search: string;
  setCode: string;
  role: PlayerRole | 'ALL';
  country: string;
  origin: 'ALL' | 'IND' | 'OS';
  status: PlayerStatus | 'ALL';
  minPoints: number;
  deccanOnly: boolean;
}

export const INITIAL_PLAYER_FILTERS: PlayerFilters = {
  search: '',
  setCode: 'ALL',
  role: 'ALL',
  country: 'ALL',
  origin: 'ALL',
  status: 'ALL',
  minPoints: 0,
  deccanOnly: false,
};
