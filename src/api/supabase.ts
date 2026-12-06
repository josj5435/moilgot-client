import { createClient } from '@supabase/supabase-js';
import { api, getCsrf } from './client';
import type { SupabaseAuthConfig } from './client';

const storageKey = 'moilgot-supabase';
const flowKey = `${storageKey}-flow`;
const verifierKey = `${storageKey}-code-verifier`;
const maxFlowAge = 10 * 60_000;
export type OAuthProvider = 'google' | 'custom:naver';
type Flow = { returnTo: string; link: boolean; startedAt: number; csrf: string; provider?: OAuthProvider };

function browserClient(config: SupabaseAuthConfig) {
  const memory = new Map<string, string>();
  return createClient(config.url, config.publishableKey, {
    auth: {
      flowType: 'pkce', storageKey, autoRefreshToken: false, detectSessionInUrl: false,
      // Only the PKCE verifier survives navigation. OAuth credentials stay in memory.
      storage: {
        getItem: (key) => key === verifierKey ? sessionStorage.getItem(key) : memory.get(key) ?? null,
        setItem: (key, value) => { if (key === verifierKey) sessionStorage.setItem(key, value); else memory.set(key, value); },
        removeItem: (key) => { if (key === verifierKey) sessionStorage.removeItem(key); else memory.delete(key); },
      },
    },
  });
}

function safeReturnPath(value: string) {
  return /^\/(?:my-rooms|join(?:\/[A-Za-z0-9]{5})?|rooms\/(?:new|[0-9a-f-]{36}))?$/.test(value) ? value : '/my-rooms';
}

export function pendingOAuthReturnPath() {
  try {
    const pending = JSON.parse(sessionStorage.getItem(flowKey) ?? 'null') as Flow | null;
    return safeReturnPath(pending?.returnTo ?? '/my-rooms');
  } catch { return '/my-rooms'; }
}

export async function startOAuth(config: SupabaseAuthConfig, provider: OAuthProvider, link: boolean, beforeRedirect?: () => void) {
  const { token: csrf } = await getCsrf();
  const flow: Flow = { returnTo: safeReturnPath(location.pathname), link, startedAt: Date.now(), csrf, provider };
  const client = browserClient(config);
  try {
    const { data, error } = await client.auth.signInWithOAuth({ provider, options: {
      redirectTo: `${location.origin}/auth/callback`, skipBrowserRedirect: true,
    } });
    if (error || !data.url) throw new Error('로그인 화면을 열지 못했어요. 다시 시도해 주세요.');
    sessionStorage.setItem(flowKey, JSON.stringify(flow));
    beforeRedirect?.();
    window.location.assign(data.url);
  } catch (error) {
    sessionStorage.removeItem(flowKey);
    sessionStorage.removeItem(verifierKey);
    throw error;
  } finally { await client.auth.dispose(); }
}

export async function finishOAuth(config: SupabaseAuthConfig) {
  const callback = new URL(window.location.href);
  const code = callback.searchParams.get('code');
  window.history.replaceState(window.history.state, '', '/auth/callback');
  const rawFlow = sessionStorage.getItem(flowKey);
  sessionStorage.removeItem(flowKey);
  const client = browserClient(config);
  try {
    const flow = JSON.parse(rawFlow ?? 'null') as Flow | null;
    if (!code || !flow || Date.now() - flow.startedAt > maxFlowAge || (await getCsrf()).token !== flow.csrf) {
      throw new Error('로그인 요청이 만료되었어요. 이전 화면에서 다시 시작해 주세요.');
    }
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.session) throw new Error('로그인 요청을 확인하지 못했어요. 다시 시도해 주세요.');
    await api(flow.link ? '/auth/supabase/link' : '/auth/supabase', {
      method: 'POST', body: { provider: flow.provider ?? 'google' },
      authProof: { token: data.session.access_token, csrf: flow.csrf },
    });
    return safeReturnPath(flow.returnTo);
  } finally {
    sessionStorage.removeItem(verifierKey);
    await client.auth.dispose();
  }
}
