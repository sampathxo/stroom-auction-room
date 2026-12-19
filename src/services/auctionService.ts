import { getSupabaseClient } from '../lib/supabase';
import { toSupabaseError } from '../lib/supabaseMappers';
import type { AuctionSettings } from '../types';

const MAX_REVERSAL_REASON_LENGTH = 500;

export function getDefaultAuctionSettings(): AuctionSettings {
  return {
    currentSetId: null,
    currentPlayerId: null,
    auctionStatus: 'idle',
    auctionStartedAt: null,
    lastUpdatedAt: new Date().toISOString(),
    currentBidInRupees: 0,
    currentLeadingTeamId: null,
    currentLeadingTeamCode: null,
    bidCount: 0,
    announcement:
      'Welcome to STROOM – THE AUCTION ROOM | 10 Franchises • ₹120 Cr Purse • 400-Player Mega Auction',
    roundName: 'Main Mega Auction',
    updatedByUid: null,
  };
}

export async function activateAuctionSet(
  setId: string,
  _adminUid?: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('activate_auction_set', {
    p_set_id: setId,
  });
  if (error) {
    throw toSupabaseError(error, `Failed to activate auction set "${setId}".`);
  }
}

export async function advanceToNextSet(
  currentSetId: string,
  _adminUid?: string
): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('advance_to_next_set', {
    p_current_set_id: currentSetId,
  });
  if (error) {
    throw toSupabaseError(error, `Failed to advance from set "${currentSetId}".`);
  }
  const result = (data ?? {}) as { nextSetId?: string };
  return result.nextSetId ?? currentSetId;
}

export async function reopenCompletedSet(
  setId: string,
  reason: string,
  _adminUid?: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('reopen_completed_set', {
    p_set_id: setId,
    p_reason: reason,
  });
  if (error) {
    throw toSupabaseError(error, `Failed to reopen set "${setId}".`);
  }
}

export async function bringPlayerToStage(
  playerId: string,
  _adminUid?: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('bring_player_to_stage', {
    p_player_id: playerId,
  });
  if (error) {
    throw toSupabaseError(error, `Failed to stage player "${playerId}".`);
  }
}

export async function placeBid(
  teamId: string,
  bidAmountInRupees: number,
  _adminUid?: string
): Promise<void> {
  if (!Number.isSafeInteger(bidAmountInRupees) || bidAmountInRupees <= 0) {
    throw new Error('Bid amount must be a positive integer in INR.');
  }
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('place_live_bid', {
    p_team_id: teamId,
    p_bid_amount_in_rupees: bidAmountInRupees,
  });
  if (error) {
    throw toSupabaseError(error, 'Failed to place live bid.');
  }
}

export async function undoLastBid(_adminUid?: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('undo_last_bid');
  if (error) {
    throw toSupabaseError(error, 'Failed to undo last bid.');
  }
}

export async function hammerSold(_adminUid?: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('hammer_sold');
  if (error) {
    throw toSupabaseError(error, 'Failed to confirm live hammer sale.');
  }
}

export async function sellPlayerDirect(
  playerId: string,
  teamId: string,
  finalPriceInRupees: number,
  _adminUid?: string
): Promise<void> {
  if (typeof playerId !== 'string' || !playerId.trim()) {
    throw new Error('A valid playerId is required.');
  }
  if (typeof teamId !== 'string' || !teamId.trim()) {
    throw new Error('A valid teamId is required.');
  }
  if (!Number.isSafeInteger(finalPriceInRupees) || finalPriceInRupees <= 0) {
    throw new Error('Sold price must be a positive integer in INR.');
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('confirm_player_sale', {
    p_player_id: playerId.trim(),
    p_team_id: teamId.trim(),
    p_sold_price_in_rupees: finalPriceInRupees,
  });
  if (error) {
    throw toSupabaseError(error, 'Sale transaction rejected.');
  }
}

export async function markPlayerUnsoldDirect(
  playerId: string,
  _adminUid?: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('mark_player_unsold', {
    p_player_id: playerId,
  });
  if (error) {
    throw toSupabaseError(error, `Failed to mark "${playerId}" unsold.`);
  }
}

export async function markPlayerWithdrawnDirect(
  playerId: string,
  _adminUid?: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('mark_player_withdrawn', {
    p_player_id: playerId,
  });
  if (error) {
    throw toSupabaseError(error, `Failed to mark "${playerId}" withdrawn.`);
  }
}

export async function reversePlayerSale(
  playerId: string,
  reason: string,
  _adminUid?: string
): Promise<void> {
  if (typeof playerId !== 'string' || !playerId.trim() || playerId.includes('/')) {
    throw new Error('A valid playerId is required.');
  }
  if (typeof reason !== 'string') {
    throw new Error('Reversal reason must be a string.');
  }
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw new Error('A non-empty reversal reason is required.');
  }
  if (trimmedReason.length > MAX_REVERSAL_REASON_LENGTH) {
    throw new Error(
      `Reversal reason must not exceed ${MAX_REVERSAL_REASON_LENGTH} characters.`
    );
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('reverse_player_sale', {
    p_player_id: playerId.trim(),
    p_reason: trimmedReason,
  });
  if (error) {
    throw toSupabaseError(error, 'Failed to reverse player sale.');
  }
}

export async function hammerUnsold(_adminUid?: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('hammer_unsold');
  if (error) {
    throw toSupabaseError(error, 'Failed to mark live player unsold.');
  }
}

export async function togglePauseAuction(
  pause: boolean,
  _adminUid?: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('toggle_pause_auction', {
    p_pause: pause,
  });
  if (error) {
    throw toSupabaseError(
      error,
      pause ? 'Failed to pause auction.' : 'Failed to resume auction.'
    );
  }
}

export async function updateAnnouncement(
  announcement: string,
  roundName: string,
  _adminUid?: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('update_auction_announcement', {
    p_announcement: announcement.trim(),
    p_round_name: roundName.trim() || 'Main Mega Auction',
  });
  if (error) {
    throw toSupabaseError(error, 'Failed to update broadcast announcement.');
  }
}

export async function clearStageToIdle(_adminUid?: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('clear_stage_to_idle');
  if (error) {
    throw toSupabaseError(error, 'Failed to reset stage to idle.');
  }
}
