import { useEffect, useState } from 'react';
import { OFFICIAL_TEAM_ORDER } from '../data/teams';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  nextRealtimeChannelName,
} from '../lib/supabase';
import { mapTeamRow } from '../lib/supabaseMappers';
import type { Team } from '../types';

interface UseTeamsResult {
  teams: Team[];
  loading: boolean;
  error: string | null;
}

function sortTeams(list: Team[]): Team[] {
  return [...list].sort((a, b) => {
    if (typeof a.order === 'number' && typeof b.order === 'number') {
      return a.order - b.order;
    }
    const idxA = OFFICIAL_TEAM_ORDER.indexOf(
      a.teamId as (typeof OFFICIAL_TEAM_ORDER)[number]
    );
    const idxB = OFFICIAL_TEAM_ORDER.indexOf(
      b.teamId as (typeof OFFICIAL_TEAM_ORDER)[number]
    );
    return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  });
}

export function useTeams(): UseTeamsResult {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const supabase = getSupabaseClient();
    let active = true;

    const loadTeams = async () => {
      const { data, error: queryError } = await supabase
        .from('teams')
        .select('*')
        .order('team_order', { ascending: true });

      if (!active) return;
      if (queryError) {
        setError(queryError.message);
        setLoading(false);
        return;
      }
      setTeams(sortTeams((data ?? []).map(mapTeamRow)));
      setError(null);
      setLoading(false);
    };

    void loadTeams();

    const channel = supabase
      .channel(nextRealtimeChannelName('stroom-teams-realtime'))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'teams' },
        () => {
          void loadTeams();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  return { teams, loading, error };
}
