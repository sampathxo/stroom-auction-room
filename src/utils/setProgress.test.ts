import { describe, expect, it } from 'vitest';
import type { AuctionSet, Player } from '../types';
import { computeAllSetsProgress } from './setProgress';

function makeSet(setId: string, order: number, totalPlayers: number): AuctionSet {
  return {
    setId,
    code: setId,
    name: `Set ${setId}`,
    subtitle: '',
    tier: 'Capped',
    order,
    totalPlayers,
    indCount: totalPlayers,
    osCount: 0,
    avgPoints: 9,
    status: 'pending',
  };
}

function makePlayer(
  playerId: string,
  setId: string,
  status: Player['status']
): Player {
  return {
    playerId,
    name: playerId,
    points: 10,
    role: 'Batsman',
    country: 'India',
    nationalityType: 'Indian',
    basePriceInRupees: 20_000_000,
    basePriceDisplay: '₹2.00 Cr',
    setId,
    setOrder: 1,
    setName: `Set ${setId}`,
    tier: 'Capped',
    globalIndex: 1,
    matches: 100,
    span: '2020–26',
    isPinnedDeccanLegend: false,
    status,
    soldPriceInRupees: status === 'sold' ? 20_000_000 : null,
    soldTeamId: status === 'sold' ? 'hyderabad' : null,
    soldTeamCode: status === 'sold' ? 'HYD' : null,
    soldAt: null,
  };
}

describe('computeAllSetsProgress', () => {
  it('orders sets sequentially and computes exact sold/unsold/available/completion metrics', () => {
    const sets = [makeSet('M2', 2, 2), makeSet('M1', 1, 3)];
    const players = [
      makePlayer('p1', 'M1', 'sold'),
      makePlayer('p2', 'M1', 'unsold'),
      makePlayer('p3', 'M1', 'withdrawn'),
      makePlayer('p4', 'M2', 'sold'),
      makePlayer('p5', 'M2', 'available'),
    ];

    const result = computeAllSetsProgress(sets, players);
    expect(result.map((r) => r.set.setId)).toEqual(['M1', 'M2']);

    expect(result[0].soldCount).toBe(1);
    expect(result[0].unsoldCount).toBe(1);
    expect(result[0].withdrawnCount).toBe(1);
    expect(result[0].availableCount).toBe(0);
    expect(result[0].completionPercent).toBe(100);
    expect(result[0].allResolved).toBe(true);

    expect(result[1].soldCount).toBe(1);
    expect(result[1].availableCount).toBe(1);
    expect(result[1].completionPercent).toBe(50);
    expect(result[1].allResolved).toBe(false);
  });
});
