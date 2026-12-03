import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { errorMessage } from '../api/client';
import { finishGoogleOAuth, pendingGoogleReturnPath } from '../api/supabase';
import { useAuth } from '../auth';
import { Layout } from '../components/Layout';

let completion: Promise<string> | undefined;

export function AuthCallback() {
  const { supabase, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [backPath] = useState(pendingGoogleReturnPath);
  const [error, setError] = useState('');
  useEffect(() => {
    if (loading || !supabase) return;
    let active = true;
    completion ??= finishGoogleOAuth(supabase);
    void completion.then(async (path) => {
      if (!active) return;
      await refresh();
      if (active) navigate(path, { replace: true });
    }).catch((cause: unknown) => { if (active) setError(errorMessage(cause)); });
    return () => { active = false; };
  }, [loading, supabase, refresh, navigate]);

  const failure = error || (!loading && !supabase ? '이 환경에서는 Supabase 로그인을 사용할 수 없어요.' : '');
  return <Layout><section className="form-card compact-card">
    <h1>구글 로그인</h1>
    {failure ? <><p className="form-error" role="alert">{failure}</p><Link to={backPath}>이전 화면으로 돌아가기</Link></>
      : <p role="status">구글 계정을 확인하고 있어요…</p>}
  </section></Layout>;
}
