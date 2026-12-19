import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { COLLECTIONS } from '../firebase/collections';
import { getFirebaseServices, isFirebaseConfigured } from '../firebase/config';
import type { AuctionSet } from '../types';

interface UseSetsResult {
  sets: AuctionSet[];
  loading: boolean;
  error: string | null;
}

export function useSets(): UseSetsResult {
  const [sets, setSets] = useState<AuctionSet[]>([]);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      return;
    }

    const { db } = getFirebaseServices();
    const q = query(
      collection(db, COLLECTIONS.AUCTION_SETS),
      orderBy('order', 'asc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setSets(snap.docs.map((d) => d.data() as AuctionSet));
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

  return { sets, loading, error };
}
