import { getSupabaseClient } from '../lib/supabase';
import { toSupabaseError } from '../lib/supabaseMappers';

/**
 * Recalculates every franchise's remaining purse (in Rupees), playersCount,
 * overseasPlayersCount, and roleCounts from authoritative 'sold' players in PostgreSQL.
 */
export async function recalculateAllTeamTotals(
  _adminUid?: string
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('reconcile_all_team_totals');
  if (error) {
    throw toSupabaseError(error, 'Failed to reconcile team totals.');
  }
}
