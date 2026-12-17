import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler, User } from './api';
import { getToken, setToken } from './storage';

type Ctx = {
  user: User | null; ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  signup: (name: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<User | null>;
  saveProfile: (data?: Record<string, any>, onboarding?: Record<string, any>) => Promise<void>;
};
const AuthContext = createContext<Ctx>(null as any);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  const logout = useCallback(async () => { await setToken(null); setUser(null); }, []);
  const refresh = useCallback(async () => {
    try { const { user } = await api<{ user: User }>('/auth/me'); setUser(user); return user; }
    catch { return null; }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => { logout(); });
    (async () => {
      if (await getToken()) await refresh();
      setReady(true);
    })();
  }, []);

  const login = async (email: string, password: string) => {
    const r = await api<{ token: string; user: User }>('/auth/login', { body: { email, password } });
    await setToken(r.token); setUser(r.user); return r.user;
  };
  const signup = async (name: string, email: string, password: string) => {
    const r = await api<{ token: string; user: User }>('/auth/signup', { body: { name, email, password } });
    await setToken(r.token); setUser(r.user); return r.user;
  };
  const saveProfile = async (data?: Record<string, any>, onboarding?: Record<string, any>) => {
    const r = await api<{ data: any; onboarding: any }>('/profile', { method: 'PUT', body: { data, onboarding } });
    setUser(u => (u ? { ...u, name: r.data.name || u.name, profile: r.data, onboarding: r.onboarding } : u));
  };
  return <AuthContext.Provider value={{ user, ready, login, signup, logout, refresh, saveProfile }}>{children}</AuthContext.Provider>;
}

/** Tiny pub/sub so screens refetch after data changes elsewhere. */
const listeners = new Set<() => void>();
export const dataChanged = () => listeners.forEach(l => l());
export function useDataVersion() {
  const [v, setV] = useState(0);
  useEffect(() => { const l = () => setV(x => x + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return v;
}
