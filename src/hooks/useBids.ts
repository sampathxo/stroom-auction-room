import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { COLLECTIONS } from '../firebase/collections';
import { getFirebaseServices, isFirebaseConfigured } from '../firebase/config';
import type { AuctionHistoryRecord } from '../types';

interface UseBidsResult {
  bids: AuctionHistoryRecord[];
  loading: boolean;
  error: string | null;
}

export function useBids(maxItems = 40): UseBidsResult {
  const [bids, setBids] = useState<AuctionHistoryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      return;
    }

    const { db } = getFirebaseServices();
    const q = query(
      collection(db, COLLECTIONS.AUCTION_HISTORY),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map(
          (d) =>
            ({
              id: d.id,
              ...(d.data() as Omit<AuctionHistoryRecord, 'id'>),
            }) as AuctionHistoryRecord
        );
        setBids(items);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [maxItems]);

  return { bids, loading, error };
}
