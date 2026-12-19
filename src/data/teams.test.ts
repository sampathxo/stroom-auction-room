import { describe, expect, it } from 'vitest';
import {
  buildInitialTeamRecord,
  getOfficialTeamLogoPath,
  STROOM_FRANCHISES,
} from './teams';

describe('STROOM official 10 franchises', () => {
  it('maintains the exact 1-10 official order and names', () => {
    expect(STROOM_FRANCHISES.map((f) => f.teamName)).toEqual([
      'Hyderabad',
      'Chennai',
      'Bengaluru',
      'Kolkata',
      'Mumbai',
      'Lucknow',
      'Rajasthan',
      'Delhi',
      'Punjab',
      'Gujarat',
    ]);
    expect(STROOM_FRANCHISES.map((f) => f.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it('assigns stable IDs, ₹120 Cr initial purse in Rupees, and canonical logo paths', () => {
    for (const franchise of STROOM_FRANCHISES) {
      const team = buildInitialTeamRecord(franchise);
      expect(team.teamId).toBe(franchise.teamName.toLowerCase());
      expect(team.fallbackLogoPath).toBe(`/assets/teams/${team.teamId}.png`);
      expect(getOfficialTeamLogoPath(team.teamId)).toBe(
        `/assets/teams/${team.teamId}.png`
      );
      expect(team.initialPurseInRupees).toBe(1_200_000_000);
      expect(team.remainingPurseInRupees).toBe(1_200_000_000);
    }
  });
});
