import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { COLLECTIONS } from '../firebase/collections';
import { getFirebaseServices, isFirebaseConfigured } from '../firebase/config';
import type { AuditLogRecord } from '../types';

interface UseAuditLogsResult {
  logs: AuditLogRecord[];
  loading: boolean;
  error: string | null;
}

export function useAuditLogs(maxItems = 100): UseAuditLogsResult {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      return;
    }

    const { db } = getFirebaseServices();
    const q = query(
      collection(db, COLLECTIONS.AUDIT_LOGS),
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
              ...(d.data() as Omit<AuditLogRecord, 'id'>),
            }) as AuditLogRecord
        );
        setLogs(items);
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

  return { logs, loading, error };
}
