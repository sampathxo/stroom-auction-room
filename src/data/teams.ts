import type { OfficialTeamId, Team } from '../types';
import { AUCTION_RULES } from '../utils/rules';

export interface FranchiseSeed {
  teamId: OfficialTeamId;
  order: number;
  teamName: string;
  shortCode: string;
  city: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  fallbackLogoPath: string;
}

export const STROOM_FRANCHISES: FranchiseSeed[] = [
  {
    teamId: 'hyderabad',
    order: 1,
    teamName: 'Hyderabad',
    shortCode: 'HYD',
    city: 'Hyderabad',
    tagline: 'Charminar Strikers • Deccan Fire',
    primaryColor: '#FF5700',
    secondaryColor: '#111111',
    fallbackLogoPath: '/assets/teams/hyderabad.png',
  },
  {
    teamId: 'chennai',
    order: 2,
    teamName: 'Chennai',
    shortCode: 'CHE',
    city: 'Chennai',
    tagline: 'Gopuram Kings • Yellow Pride',
    primaryColor: '#FFD100',
    secondaryColor: '#0A1931',
    fallbackLogoPath: '/assets/teams/chennai.png',
  },
  {
    teamId: 'bengaluru',
    order: 3,
    teamName: 'Bengaluru',
    shortCode: 'BLR',
    city: 'Bengaluru',
    tagline: 'Vidhana Royals • Bold Crimson',
    primaryColor: '#D5001C',
    secondaryColor: '#121212',
    fallbackLogoPath: '/assets/teams/bengaluru.png',
  },
  {
    teamId: 'kolkata',
    order: 4,
    teamName: 'Kolkata',
    shortCode: 'KOL',
    city: 'Kolkata',
    tagline: 'Howrah Knights • Purple & Gold',
    primaryColor: '#6E14C9',
    secondaryColor: '#F5C451',
    fallbackLogoPath: '/assets/teams/kolkata.png',
  },
  {
    teamId: 'mumbai',
    order: 5,
    teamName: 'Mumbai',
    shortCode: 'MUM',
    city: 'Mumbai',
    tagline: 'Gateway Titans • Royal Blue',
    primaryColor: '#004BA0',
    secondaryColor: '#D4AF37',
    fallbackLogoPath: '/assets/teams/mumbai.png',
  },
  {
    teamId: 'lucknow',
    order: 6,
    teamName: 'Lucknow',
    shortCode: 'LKN',
    city: 'Lucknow',
    tagline: 'Imambara Nawabs • Azure Navy',
    primaryColor: '#00A8E8',
    secondaryColor: '#091B36',
    fallbackLogoPath: '/assets/teams/lucknow.png',
  },
  {
    teamId: 'rajasthan',
    order: 7,
    teamName: 'Rajasthan',
    shortCode: 'RAJ',
    city: 'Jaipur',
    tagline: 'Hawa Mahal Royals • Pink Dynasty',
    primaryColor: '#EA1A85',
    secondaryColor: '#151A30',
    fallbackLogoPath: '/assets/teams/rajasthan.png',
  },
  {
    teamId: 'delhi',
    order: 8,
    teamName: 'Delhi',
    shortCode: 'DEL',
    city: 'New Delhi',
    tagline: 'India Gate Capitals • Cobalt Red',
    primaryColor: '#0046D5',
    secondaryColor: '#E11D48',
    fallbackLogoPath: '/assets/teams/delhi.png',
  },
  {
    teamId: 'punjab',
    order: 9,
    teamName: 'Punjab',
    shortCode: 'PUN',
    city: 'Mohali',
    tagline: 'Amritsar Kings • Scarlet Steel',
    primaryColor: '#D71920',
    secondaryColor: '#E2E8F0',
    fallbackLogoPath: '/assets/teams/punjab.png',
  },
  {
    teamId: 'gujarat',
    order: 10,
    teamName: 'Gujarat',
    shortCode: 'GUJ',
    city: 'Ahmedabad',
    tagline: 'Sabarmati Titans • Midnight Gold',
    primaryColor: '#0B2447',
    secondaryColor: '#38BDF8',
    fallbackLogoPath: '/assets/teams/gujarat.png',
  },
];

export const OFFICIAL_TEAM_ORDER: OfficialTeamId[] = STROOM_FRANCHISES.map(
  (f) => f.teamId
);

export function getOfficialTeamLogoPath(teamId: string): string {
  const found = STROOM_FRANCHISES.find(
    (f) =>
      f.teamId === teamId.toLowerCase() ||
      f.shortCode.toLowerCase() === teamId.toLowerCase()
  );
  return found?.fallbackLogoPath ?? `/assets/teams/${teamId.toLowerCase()}.png`;
}

export function buildInitialTeamRecord(
  franchise: FranchiseSeed,
  storageLogoUrl?: string
): Team {
  return {
    teamId: franchise.teamId,
    order: franchise.order,
    teamName: franchise.teamName,
    shortCode: franchise.shortCode,
    city: franchise.city,
    tagline: franchise.tagline,
    primaryColor: franchise.primaryColor,
    secondaryColor: franchise.secondaryColor,
    logoPath: storageLogoUrl ?? franchise.fallbackLogoPath,
    fallbackLogoPath: franchise.fallbackLogoPath,
    initialPurseInRupees: AUCTION_RULES.INITIAL_PURSE_IN_RUPEES,
    remainingPurseInRupees: AUCTION_RULES.INITIAL_PURSE_IN_RUPEES,
    playersCount: 0,
    overseasPlayersCount: 0,
    roleCounts: {
      Batsman: 0,
      Bowler: 0,
      'All-Rounder': 0,
      Wicketkeeper: 0,
    },
    minSquadSize: AUCTION_RULES.MIN_SQUAD_SIZE,
    maxSquadSize: AUCTION_RULES.MAX_SQUAD_SIZE,
    maxOverseas: AUCTION_RULES.MAX_OVERSEAS_SQUAD,
  };
}
