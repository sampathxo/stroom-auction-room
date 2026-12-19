import { getSupabaseClient } from '../lib/supabase';
import { toSupabaseError } from '../lib/supabaseMappers';

/**
 * Moves all currently 'unsold' players back to 'available' for an Accelerated Round
 * using the admin-protected PostgreSQL RPC.
 */
export async function reopenUnsoldPlayersForAcceleratedRound(
  _adminUid?: string
): Promise<number> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('reopen_unsold_players');
  if (error) {
    throw toSupabaseError(error, 'Failed to reopen unsold players.');
  }
  const result = (data ?? {}) as { reopenedCount?: number };
  return Number(result.reopenedCount ?? 0);
}
