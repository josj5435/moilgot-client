import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import { api, errorMessage } from './api/client';
import type { SupabaseAuthConfig, User } from './api/client';

type AuthState = { user: User | null; loading: boolean; error: string; googleClientId: string | null; supabase: SupabaseAuthConfig | null; naverEnabled: boolean; refresh: () => Promise<void>; logout: () => Promise<void> };
const AuthContext = createContext<AuthState | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [supabase, setSupabase] = useState<SupabaseAuthConfig | null>(null);
  const [naverEnabled, setNaverEnabled] = useState(false);
  const refresh = useCallback(async () => {
    const result = await api<{ user: User | null }>('/me');
    setUser(result.user);
    setError('');
  }, []);
  useEffect(() => {
    const onFocus = () => { void refresh().catch((error: unknown) => setError(errorMessage(error))); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refresh]);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([api<{ user: User | null }>('/me', { signal: controller.signal }),
      api<{ googleClientId: string | null; supabase: SupabaseAuthConfig | null; naverEnabled?: boolean }>('/auth/config', { signal: controller.signal })])
      .then(([me, config]) => { setUser(me.user); setGoogleClientId(config.googleClientId); setSupabase(config.supabase); setNaverEnabled(config.naverEnabled === true); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setError(errorMessage(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  async function logout() { await api('/sessions/current', { method: 'DELETE' }); await refresh(); }
  return <AuthContext.Provider value={{ user, loading, error, googleClientId, supabase, naverEnabled, refresh, logout }}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider required');
  return context;
}
