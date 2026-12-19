import { useEffect, useState } from 'react';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  nextRealtimeChannelName,
} from '../lib/supabase';
import { mapAuctionHistoryRow } from '../lib/supabaseMappers';
import type { AuctionHistoryRecord } from '../types';

interface UseBidsResult {
  bids: AuctionHistoryRecord[];
  loading: boolean;
  error: string | null;
}

export function useBids(maxItems = 40): UseBidsResult {
  const [bids, setBids] = useState<AuctionHistoryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const supabase = getSupabaseClient();
    let active = true;

    const loadBids = async () => {
      const { data, error: queryError } = await supabase
        .from('auction_history')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(maxItems);

      if (!active) return;
      if (queryError) {
        setError(queryError.message);
        setLoading(false);
        return;
      }
      setBids((data ?? []).map(mapAuctionHistoryRow));
      setError(null);
      setLoading(false);
    };

    void loadBids();

    const channel = supabase
      .channel(nextRealtimeChannelName(`stroom-history-realtime-${maxItems}`))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'auction_history' },
        () => {
          void loadBids();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [maxItems]);

  return { bids, loading, error };
}
