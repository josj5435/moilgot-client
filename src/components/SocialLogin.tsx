import { useEffect, useRef, useState } from 'react';
import { ApiError, api, errorMessage, getCsrf } from '../api/client';
import { useAuth } from '../auth';
import type { OAuthProvider } from '../api/supabase';

declare global {
  interface Window {
    google?: { accounts: { id: {
      initialize: (config: { client_id: string; nonce: string; callback: (result: { credential: string }) => void; auto_select: boolean }) => void;
      renderButton: (element: HTMLElement, options: { type: string; theme: string; size: string; text: string; width: number; locale: string }) => void;
    } } };
  }
}
let googleScript: Promise<void> | undefined;
function loadGoogle() {
  if (window.google) return Promise.resolve();
  if (!googleScript) googleScript = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); googleScript = undefined; reject(new Error('구글 로그인 화면을 불러오지 못했어요. 네트워크 연결을 확인해 주세요.')); };
    document.head.appendChild(script);
  });
  return googleScript;
}
export function SocialLogin({ link = false, allowSeparateLogin = false, onSuccess, beforeRedirect, only }: {
  link?: boolean; allowSeparateLogin?: boolean; onSuccess?: () => void; beforeRedirect?: () => void; only?: OAuthProvider;
}) {
  const { googleClientId, supabase, naverEnabled, refresh, user } = useAuth();
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [separateLogin, setSeparateLogin] = useState(false);
  const [redirecting, setRedirecting] = useState<OAuthProvider | null>(null);
  const completed = useRef(onSuccess);
  completed.current = onSuccess;
  useEffect(() => {
    if (!googleClientId || only === 'custom:naver') return;
    let active = true;
    let submitting = false;
    setError('');
    setBusy(false);
    Promise.all([loadGoogle(), getCsrf()]).then(([, csrf]) => {
      if (!active || !container.current || !window.google) return;
      container.current.replaceChildren();
      window.google.accounts.id.initialize({ client_id: googleClientId, nonce: csrf.googleNonce, auto_select: false,
        callback: (result) => {
          if (!active || submitting) return;
          submitting = true;
          setBusy(true);
          api(link && !separateLogin ? '/auth/google/link' : '/auth/google', { method: 'POST', body: { credential: result.credential } })
            .then(refresh).then(() => { if (active) completed.current?.(); })
            .catch((error: unknown) => { if (active) { setError(errorMessage(error)); setConflict(error instanceof ApiError && error.code === 'GOOGLE_LINK_CONFLICT'); } })
            .finally(() => { submitting = false; if (active) setBusy(false); });
        } });
      window.google.accounts.id.renderButton(container.current, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', width: 300, locale: 'ko' });
    }).catch((error: unknown) => { if (active) setError(errorMessage(error)); });
    return () => { active = false; };
  }, [googleClientId, link, separateLogin, user?.authMethod, user?.id, retry, refresh, only]);
  async function redirect(provider: OAuthProvider) {
    if (!supabase || redirecting) return;
    setRedirecting(provider); setError('');
    try {
      const { startOAuth } = await import('../api/supabase');
      await startOAuth(supabase, provider, link, beforeRedirect);
    } catch (cause) {
      setError(errorMessage(cause)); setRedirecting(null);
    }
  }
  if (supabase) return <div className="google-area">
    <div className="social-login-actions">
      {only !== 'custom:naver' && <button type="button" className="secondary-button" disabled={Boolean(redirecting)} onClick={() => void redirect('google')}>
        <span className="social-login-logo google-login-logo" aria-hidden="true" />
        {redirecting === 'google' ? '구글 로그인으로 이동 중…' : link ? '구글 계정 연결' : 'Google로 계속하기'}
      </button>}
      {naverEnabled && only !== 'google' && <button type="button" className="primary-button naver-login-button" disabled={Boolean(redirecting)} onClick={() => void redirect('custom:naver')}>
        <span className="social-login-logo naver-login-logo" aria-hidden="true" />
        {redirecting === 'custom:naver' ? '네이버 로그인으로 이동 중…' : link ? '네이버 계정 연결' : '네이버로 계속하기'}
      </button>}
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
  if (only === 'custom:naver') return null;
  if (!googleClientId) return <p className="hint google-unavailable">구글 로그인 준비 중입니다. 클라이언트 ID 설정 후 사용할 수 있어요.</p>;
  return <div className="google-area">{separateLogin && <p className="hint">기존 구글 계정의 참여 기록으로 로그인합니다. 현재 게스트 기록은 합치지 않습니다.</p>}<div ref={container} />{busy && <p role="status">구글 계정 확인 중…</p>}{error && <><p className="form-error" role="alert">{error}</p><button type="button" className="text-button" onClick={() => setRetry((value) => value + 1)}>다시 불러오기</button>{conflict && allowSeparateLogin && <button type="button" className="secondary-button" onClick={() => { setSeparateLogin(true); setConflict(false); }}>기존 구글 참여 기록으로 로그인</button>}</>}</div>;
}
