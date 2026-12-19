import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { OFFICIAL_TEAM_ORDER } from '../data/teams';
import { COLLECTIONS } from '../firebase/collections';
import { getFirebaseServices, isFirebaseConfigured } from '../firebase/config';
import type { Team } from '../types';

interface UseTeamsResult {
  teams: Team[];
  loading: boolean;
  error: string | null;
}

export function useTeams(): UseTeamsResult {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      return;
    }

    const { db } = getFirebaseServices();
    const unsubscribe = onSnapshot(
      collection(db, COLLECTIONS.TEAMS),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Team)
          .sort((a, b) => {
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
        setTeams(list);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return { teams, loading, error };
}
