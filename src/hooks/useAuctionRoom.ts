import { useEffect, useState } from 'react';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  nextRealtimeChannelName,
} from '../lib/supabase';
import { mapAuctionSettingsRow } from '../lib/supabaseMappers';
import { getDefaultAuctionSettings } from '../services/auctionService';
import type { AuctionSettings } from '../types';
import type { Database } from '../types/supabase';

interface UseAuctionRoomResult {
  room: AuctionSettings | null;
  loading: boolean;
  error: string | null;
  initialized: boolean;
}

type SettingsRow = Database['public']['Tables']['auction_settings']['Row'];

export function useAuctionRoom(): UseAuctionRoomResult {
  const [room, setRoom] = useState<AuctionSettings | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [initialized, setInitialized] = useState<boolean>(false);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const supabase = getSupabaseClient();
    let active = true;

    const loadRoom = async () => {
      const { data, error: queryError } = await supabase
        .from('auction_settings')
        .select('*')
        .eq('id', 'live')
        .maybeSingle();

      if (!active) return;
      if (queryError) {
        setError(queryError.message);
        setLoading(false);
        return;
      }
      if (data) {
        setRoom(mapAuctionSettingsRow(data));
        setInitialized(true);
      } else {
        setRoom(getDefaultAuctionSettings());
        setInitialized(false);
      }
      setError(null);
      setLoading(false);
    };

    void loadRoom();

    const channel = supabase
      .channel(nextRealtimeChannelName('stroom-settings-realtime'))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'auction_settings', filter: 'id=eq.live' },
        (payload) => {
          if (!active) return;
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            setRoom(mapAuctionSettingsRow(payload.new as SettingsRow));
            setInitialized(true);
            setError(null);
          } else {
            void loadRoom();
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  return { room, loading, error, initialized };
}
