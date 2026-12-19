import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { COLLECTIONS, LIVE_SETTINGS_DOC_ID } from '../firebase/collections';
import { getFirebaseServices, isFirebaseConfigured } from '../firebase/config';
import { getDefaultAuctionSettings } from '../services/auctionService';
import type { AuctionSettings } from '../types';

interface UseAuctionRoomResult {
  room: AuctionSettings | null;
  loading: boolean;
  error: string | null;
  initialized: boolean;
}

export function useAuctionRoom(): UseAuctionRoomResult {
  const [room, setRoom] = useState<AuctionSettings | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [initialized, setInitialized] = useState<boolean>(false);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      return;
    }

    const { db } = getFirebaseServices();
    const settingsRef = doc(db, COLLECTIONS.AUCTION_SETTINGS, LIVE_SETTINGS_DOC_ID);
    const unsubscribe = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          setRoom(snap.data() as AuctionSettings);
          setInitialized(true);
        } else {
          setRoom(getDefaultAuctionSettings());
          setInitialized(false);
        }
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

  return { room, loading, error, initialized };
}
