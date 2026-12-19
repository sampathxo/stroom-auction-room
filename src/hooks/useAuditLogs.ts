import { useEffect, useState } from 'react';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  nextRealtimeChannelName,
} from '../lib/supabase';
import { mapAuditLogRow } from '../lib/supabaseMappers';
import type { AuditLogRecord } from '../types';

interface UseAuditLogsResult {
  logs: AuditLogRecord[];
  loading: boolean;
  error: string | null;
}

export function useAuditLogs(maxItems = 100): UseAuditLogsResult {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const supabase = getSupabaseClient();
    let active = true;

    const loadLogs = async () => {
      const { data, error: queryError } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(maxItems);

      if (!active) return;
      if (queryError) {
        setError(queryError.message);
        setLoading(false);
        return;
      }
      setLogs((data ?? []).map(mapAuditLogRow));
      setError(null);
      setLoading(false);
    };

    void loadLogs();

    const channel = supabase
      .channel(nextRealtimeChannelName(`stroom-audit-realtime-${maxItems}`))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'audit_logs' },
        () => {
          void loadLogs();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [maxItems]);

  return { logs, loading, error };
}
