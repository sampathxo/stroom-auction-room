import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { COLLECTIONS } from '../firebase/collections';
import { getFirebaseServices, isFirebaseConfigured } from '../firebase/config';
import type { Player } from '../types';

interface UsePlayersResult {
  players: Player[];
  loading: boolean;
  error: string | null;
}

export function usePlayers(): UsePlayersResult {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      return;
    }

    const { db } = getFirebaseServices();
    const q = query(
      collection(db, COLLECTIONS.PLAYERS),
      orderBy('globalIndex', 'asc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setPlayers(snap.docs.map((d) => d.data() as Player));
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

  return { players, loading, error };
}
