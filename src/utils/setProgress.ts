import type { AuctionSet, Player } from '../types';

export interface ComputedSetProgress {
  set: AuctionSet;
  totalPlayers: number;
  soldCount: number;
  unsoldCount: number;
  withdrawnCount: number;
  availableCount: number;
  resolvedCount: number;
  completionPercent: number;
  allResolved: boolean;
}

export function computeAllSetsProgress(
  sets: AuctionSet[],
  players: Player[]
): ComputedSetProgress[] {
  const bySet = new Map<string, Player[]>();
  for (const p of players) {
    const arr = bySet.get(p.setId);
    if (arr) arr.push(p);
    else bySet.set(p.setId, [p]);
  }

  return [...sets]
    .sort((a, b) => a.order - b.order)
    .map((set) => {
      const list = bySet.get(set.setId) ?? [];
      let soldCount = 0;
      let unsoldCount = 0;
      let withdrawnCount = 0;
      let availableCount = 0;

      for (const p of list) {
        if (p.status === 'sold') soldCount += 1;
        else if (p.status === 'unsold') unsoldCount += 1;
        else if (p.status === 'withdrawn') withdrawnCount += 1;
        else availableCount += 1;
      }

      const totalPlayers = set.totalPlayers || list.length;
      const resolvedCount = soldCount + unsoldCount + withdrawnCount;
      const completionPercent =
        totalPlayers > 0
          ? Math.min(100, Math.round((resolvedCount / totalPlayers) * 100))
          : 0;

      return {
        set,
        totalPlayers,
        soldCount,
        unsoldCount,
        withdrawnCount,
        availableCount,
        resolvedCount,
        completionPercent,
        allResolved: totalPlayers > 0 && availableCount === 0,
      };
    });
}
