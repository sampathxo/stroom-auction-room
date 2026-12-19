import { useEffect, useState } from 'react';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  nextRealtimeChannelName,
} from '../lib/supabase';
import { mapPlayerRow } from '../lib/supabaseMappers';
import type { Player } from '../types';
import type { Database } from '../types/supabase';

interface UsePlayersResult {
  players: Player[];
  loading: boolean;
  error: string | null;
}

type PlayerRow = Database['public']['Tables']['players']['Row'];

export function usePlayers(): UsePlayersResult {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const supabase = getSupabaseClient();
    let active = true;

    const loadPlayers = async () => {
      const { data, error: queryError } = await supabase
        .from('players')
        .select('*')
        .order('global_index', { ascending: true })
        .range(0, 999);

      if (!active) return;
      if (queryError) {
        setError(queryError.message);
        setLoading(false);
        return;
      }
      setPlayers((data ?? []).map(mapPlayerRow));
      setError(null);
      setLoading(false);
    };

    void loadPlayers();

    const channel = supabase
      .channel(nextRealtimeChannelName('stroom-players-realtime'))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'players' },
        (payload) => {
          if (!active) return;
          if (payload.eventType === 'UPDATE' || payload.eventType === 'INSERT') {
            const nextPlayer = mapPlayerRow(payload.new as PlayerRow);
            setPlayers((prev) => {
              const idx = prev.findIndex((p) => p.playerId === nextPlayer.playerId);
              if (idx === -1) {
                return [...prev, nextPlayer].sort((a, b) => a.globalIndex - b.globalIndex);
              }
              const copy = [...prev];
              copy[idx] = nextPlayer;
              return copy;
            });
          } else {
            void loadPlayers();
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  return { players, loading, error };
}
