import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api } from './api';
import { useDataVersion } from './auth';

/** Fetches on mount, on screen focus and whenever data changes elsewhere in the app. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const version = useDataVersion();
  const hasData = useRef(false);
  const load = useCallback(async (mode: 'initial' | 'refresh' | 'silent' = 'silent') => {
    if (!path) return;
    if (mode === 'refresh') setRefreshing(true);
    if (!hasData.current) setLoading(true);
    try { const d = await api<T>(path); setData(d); hasData.current = true; setError(null); }
    catch (e: any) { setError(e.message); }
    finally { setLoading(false); setRefreshing(false); }
  }, [path]);
  useEffect(() => { hasData.current = false; load('initial'); }, [path]);
  useEffect(() => { if (version) load(); }, [version]);
  useFocusEffect(useCallback(() => { if (hasData.current) load(); }, [load]));
  return { data, error, loading, refreshing, reload: () => load('refresh'), setData };
}
