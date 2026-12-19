import type { BidEligibilityResult, Player, Team } from '../types';
import { formatInr } from './currency';

export const AUCTION_RULES = {
  TOTAL_TEAMS: 10,
  INITIAL_PURSE_IN_RUPEES: 1_200_000_000, // ₹120 Crore
  MIN_SQUAD_SIZE: 18,
  MAX_SQUAD_SIZE: 25,
  MAX_OVERSEAS_SQUAD: 8,
  MAX_OVERSEAS_XI: 4,
  MIN_PLAYER_BASE_IN_RUPEES: 3_000_000, // ₹30 Lakh minimum reserve per slot
} as const;

/**
 * Calculates the maximum bid in Rupees a team can legally place while reserving
 * ₹30 Lakh per remaining mandatory slot needed to reach the 18-player minimum squad.
 */
export function calculateMaxAllowedBidRupees(team: Team): number {
  const slotsNeededAfterThis = Math.max(
    0,
    team.minSquadSize - (team.playersCount + 1)
  );
  const reserveNeeded =
    slotsNeededAfterThis * AUCTION_RULES.MIN_PLAYER_BASE_IN_RUPEES;
  return Math.max(0, team.remainingPurseInRupees - reserveNeeded);
}

/**
 * Validates whether a franchise can legally place `bidAmountInRupees` on `player`
 * during live paddle bidding (including minimum-squad reserve protection).
 */
export function evaluateBidEligibility(
  team: Team,
  player: Player,
  bidAmountInRupees: number
): BidEligibilityResult {
  const maxAllowedBidRupees = calculateMaxAllowedBidRupees(team);

  if (team.playersCount >= team.maxSquadSize) {
    return {
      allowed: false,
      reason: `${team.shortCode} has reached the maximum squad size (${team.maxSquadSize}).`,
      maxAllowedBidRupees: 0,
    };
  }

  if (
    player.nationalityType === 'Overseas' &&
    team.overseasPlayersCount >= team.maxOverseas
  ) {
    return {
      allowed: false,
      reason: `${team.shortCode} has filled all ${team.maxOverseas} overseas slots.`,
      maxAllowedBidRupees: 0,
    };
  }

  if (bidAmountInRupees > team.remainingPurseInRupees) {
    return {
      allowed: false,
      reason: `Insufficient purse (${formatInr(team.remainingPurseInRupees)} remaining).`,
      maxAllowedBidRupees,
    };
  }

  if (bidAmountInRupees > maxAllowedBidRupees) {
    const slotsLeft = Math.max(0, team.minSquadSize - (team.playersCount + 1));
    return {
      allowed: false,
      reason: `Exceeds max safe bid (${formatInr(maxAllowedBidRupees)}). Must reserve ₹30L × ${slotsLeft} slots to reach ${team.minSquadSize} players.`,
      maxAllowedBidRupees,
    };
  }

  let warning: string | undefined;
  if (
    team.playersCount + 1 < team.minSquadSize &&
    maxAllowedBidRupees - bidAmountInRupees < 10_000_000
  ) {
    warning = 'Purse approaching minimum-squad reserve threshold';
  }

  return {
    allowed: true,
    warning,
    maxAllowedBidRupees,
  };
}

/**
 * Validates all mandatory direct-sale invariants before committing a SOLD transaction.
 */
export function validateDirectSale(
  team: Team,
  player: Player,
  finalPriceInRupees: number
): BidEligibilityResult {
  const maxSafe = calculateMaxAllowedBidRupees(team);

  if (player.status !== 'available' && player.status !== 'live') {
    return {
      allowed: false,
      reason: `${player.name} is no longer available (current status: ${player.status.toUpperCase()}).`,
      maxAllowedBidRupees: team.remainingPurseInRupees,
    };
  }

  if (player.soldTeamId !== null) {
    return {
      allowed: false,
      reason: `${player.name} is already assigned to ${player.soldTeamCode ?? player.soldTeamId}.`,
      maxAllowedBidRupees: team.remainingPurseInRupees,
    };
  }

  if (
    !Number.isInteger(finalPriceInRupees) ||
    finalPriceInRupees < player.basePriceInRupees
  ) {
    return {
      allowed: false,
      reason: `Final sold price must be an integer >= base price (${player.basePriceDisplay || formatInr(player.basePriceInRupees)}).`,
      maxAllowedBidRupees: team.remainingPurseInRupees,
    };
  }

  if (team.playersCount >= team.maxSquadSize) {
    return {
      allowed: false,
      reason: `${team.teamName} has already reached the maximum ${team.maxSquadSize} players.`,
      maxAllowedBidRupees: 0,
    };
  }

  if (
    player.nationalityType === 'Overseas' &&
    team.overseasPlayersCount >= team.maxOverseas
  ) {
    return {
      allowed: false,
      reason: `${team.teamName} has already filled all ${team.maxOverseas} overseas slots.`,
      maxAllowedBidRupees: 0,
    };
  }

  if (finalPriceInRupees > team.remainingPurseInRupees) {
    return {
      allowed: false,
      reason: `${team.teamName} has insufficient remaining purse (${formatInr(team.remainingPurseInRupees)}).`,
      maxAllowedBidRupees: team.remainingPurseInRupees,
    };
  }

  let warning: string | undefined;
  if (finalPriceInRupees > maxSafe) {
    warning = `Note: leaves less than ₹30L per slot toward the ${team.minSquadSize}-player minimum (safe max: ${formatInr(maxSafe)}).`;
  }

  return {
    allowed: true,
    warning,
    maxAllowedBidRupees: team.remainingPurseInRupees,
  };
}
