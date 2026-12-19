import { useEffect, useState } from 'react';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  nextRealtimeChannelName,
} from '../lib/supabase';
import { mapAuctionSetRow } from '../lib/supabaseMappers';
import type { AuctionSet } from '../types';

interface UseSetsResult {
  sets: AuctionSet[];
  loading: boolean;
  error: string | null;
}

export function useSets(): UseSetsResult {
  const [sets, setSets] = useState<AuctionSet[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const supabase = getSupabaseClient();
    let active = true;

    const loadSets = async () => {
      const { data, error: queryError } = await supabase
        .from('auction_sets')
        .select('*')
        .order('set_order', { ascending: true });

      if (!active) return;
      if (queryError) {
        setError(queryError.message);
        setLoading(false);
        return;
      }
      setSets((data ?? []).map(mapAuctionSetRow));
      setError(null);
      setLoading(false);
    };

    void loadSets();

    const channel = supabase
      .channel(nextRealtimeChannelName('stroom-sets-realtime'))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'auction_sets' },
        () => {
          void loadSets();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  return { sets, loading, error };
}
