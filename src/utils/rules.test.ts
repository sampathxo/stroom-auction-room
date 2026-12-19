import { describe, expect, it } from 'vitest';
import type { Player, Team } from '../types';
import {
  calculateMaxAllowedBidRupees,
  evaluateBidEligibility,
  validateDirectSale,
} from './rules';

function makeTeam(overrides: Partial<Team> = {}): Team {
  return {
    teamId: 'hyderabad',
    order: 1,
    teamName: 'Hyderabad',
    shortCode: 'HYD',
    city: 'Hyderabad',
    tagline: 'Test',
    primaryColor: '#FF5700',
    secondaryColor: '#111111',
    logoPath: '/assets/teams/hyderabad.png',
    fallbackLogoPath: '/assets/teams/hyderabad.png',
    initialPurseInRupees: 1_200_000_000,
    remainingPurseInRupees: 1_200_000_000,
    playersCount: 0,
    overseasPlayersCount: 0,
    roleCounts: {
      Batsman: 0,
      Bowler: 0,
      'All-Rounder': 0,
      Wicketkeeper: 0,
    },
    minSquadSize: 18,
    maxSquadSize: 25,
    maxOverseas: 8,
    ...overrides,
  };
}

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    playerId: 'm1-01-virat-kohli',
    name: 'Virat Kohli',
    points: 10,
    role: 'Batsman',
    country: 'India',
    nationalityType: 'Indian',
    basePriceInRupees: 20_000_000,
    basePriceDisplay: '₹2.00 Cr',
    setId: 'M1',
    setOrder: 1,
    setName: 'Marquee Set 1',
    tier: 'Capped',
    globalIndex: 1,
    matches: 282,
    span: '2008–26',
    isPinnedDeccanLegend: false,
    status: 'live',
    soldTeamId: null,
    soldTeamCode: null,
    soldPriceInRupees: null,
    soldAt: null,
    ...overrides,
  };
}

describe('STROOM auction rules (Rupee integer math)', () => {
  it('reserves ₹30 Lakh per remaining mandatory slot toward 18 players', () => {
    const emptyTeam = makeTeam({
      remainingPurseInRupees: 1_200_000_000,
      playersCount: 0,
    });
    // 17 slots * 3,000,000 = 51,000,000 reserved -> 1,149,000,000 max bid
    expect(calculateMaxAllowedBidRupees(emptyTeam)).toBe(1_149_000_000);
  });

  it('requires zero reserve once buying this player reaches 18', () => {
    const teamAt17 = makeTeam({
      remainingPurseInRupees: 100_000_000,
      playersCount: 17,
    });
    expect(calculateMaxAllowedBidRupees(teamAt17)).toBe(100_000_000);
  });

  it('blocks bidding when squad reaches max 25', () => {
    const fullTeam = makeTeam({
      playersCount: 25,
      remainingPurseInRupees: 200_000_000,
    });
    const res = evaluateBidEligibility(fullTeam, makePlayer(), 20_000_000);
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('25');
  });

  it('blocks overseas player when team already has 8 overseas players', () => {
    const osFullTeam = makeTeam({ overseasPlayersCount: 8, playersCount: 15 });
    const osPlayer = makePlayer({
      country: 'Australia',
      nationalityType: 'Overseas',
    });
    const res = evaluateBidEligibility(osFullTeam, osPlayer, 20_000_000);
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('8 overseas');
  });

  it('allows Indian player even when 8 overseas slots are filled', () => {
    const osFullTeam = makeTeam({
      overseasPlayersCount: 8,
      playersCount: 15,
      remainingPurseInRupees: 200_000_000,
    });
    const indPlayer = makePlayer({
      country: 'India',
      nationalityType: 'Indian',
    });
    const res = evaluateBidEligibility(osFullTeam, indPlayer, 20_000_000);
    expect(res.allowed).toBe(true);
  });

  it('enforces all direct sale invariants in validateDirectSale', () => {
    const team = makeTeam({
      remainingPurseInRupees: 50_000_000,
      playersCount: 10,
    });
    const player = makePlayer({
      status: 'available',
      basePriceInRupees: 20_000_000,
    });

    expect(validateDirectSale(team, player, 25_000_000).allowed).toBe(true);
    expect(validateDirectSale(team, player, 15_000_000).allowed).toBe(false);
    expect(validateDirectSale(team, player, 60_000_000).allowed).toBe(false);
    expect(
      validateDirectSale(
        team,
        makePlayer({ status: 'sold', soldTeamId: 'chennai' }),
        25_000_000
      ).allowed
    ).toBe(false);
    expect(
      validateDirectSale(team, makePlayer({ status: 'withdrawn' }), 25_000_000)
        .allowed
    ).toBe(false);
  });
});
