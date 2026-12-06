import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import type { Invite } from '../api/client';
import { useAuth } from '../auth';
import { Layout } from '../components/Layout';
import { EntryHeading } from '../components/EntryHeading';
import { AccountPanel } from '../components/AccountPanel';
import { SocialLogin } from '../components/SocialLogin';
import { LegacyIdentities } from '../components/LegacyIdentities';

const inviteDeadline = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function JoinRoom() {
  const { code } = useParams();
  const [searchParams] = useSearchParams();
  const reenter = searchParams.get('mode') === 'login';
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [inputCode, setInputCode] = useState('');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [retry, setRetry] = useState(0);
  const currentInvite = invite?.code === code?.toUpperCase() ? invite : null;
  const closed = currentInvite?.status === 'CLOSED';
  const requiresSocialLogin = currentInvite?.requiresSocialLogin ?? currentInvite?.requiresGoogle;

  useEffect(() => {
    if (!code || loading) return;
    const controller = new AbortController();
    setChecking(true); setError(''); setInvite(null);
    api<Invite>(`/invites/${encodeURIComponent(code.toUpperCase())}`, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setInvite(result);
        if (result.roomId && (result.isOwner || !(result.requiresSocialLogin ?? result.requiresGoogle))) navigate(`/rooms/${result.roomId}`, { replace: true });
      }).catch((error: unknown) => { if (!controller.signal.aborted) setError(errorMessage(error)); })
      .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [code, loading, user?.id, user?.authMethod, user?.roomId, retry, navigate]);

  function lookup(event: FormEvent) {
    event.preventDefault();
    navigate(`/join/${inputCode}`);
  }

  async function join(event: FormEvent) {
    event.preventDefault();
    if (!currentInvite || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<{ roomId: string }>('/rooms/join', {
        method: 'POST', body: { code: currentInvite.code, ...(currentInvite.nickname ? {} : { nickname }) },
      });
      navigate(`/rooms/${result.roomId}`);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <Layout joining>
    <div className="entry-flow">
      {!code ? <section className="form-card entry-card">
        <EntryHeading><h1>초대 코드로 입장</h1></EntryHeading>
        <form className="entry-content stack-form" onSubmit={lookup}>
          <label>초대 코드 5자리
            <input className="code-input" value={inputCode} onChange={(event) => setInputCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))} minLength={5} pattern="[A-Z0-9]{5}" required autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="A7K2Q" />
          </label>
          <button className="primary-button">모임방 찾기</button>
        </form>
      </section> : <>
        {user?.authMethod === 'GUEST_LEGACY' ? <LegacyIdentities /> : currentInvite ? <section className="form-card entry-card">
          <EntryHeading>
            <p className="join-invite-code">초대 코드 <strong>{currentInvite.code}</strong></p>
            <h1>{currentInvite.title ?? '마감된 모임'}</h1>
            {currentInvite.expiresAt && <p className="join-deadline"><span>마감</span> <time dateTime={currentInvite.expiresAt}>{inviteDeadline.format(new Date(currentInvite.expiresAt))}</time></p>}
          </EntryHeading>
          <div className="entry-content">
            {closed && <p className="join-description">개최자는 마감 후 7일 동안 결과를 볼 수 있어요.</p>}
            {currentInvite.participantAuthLevel === 'LENIENT' ? <>
              <AccountPanel key={`${currentInvite.code}:${reenter}`} code={currentInvite.code} allowRegister={!closed} reenter={reenter} />
              {closed && <details className="join-help join-result-access">
                <summary>연결한 소셜 계정으로 결과 보기</summary>
                <SocialLogin />
              </details>}
            </> : closed || requiresSocialLogin ? <>
              {!closed && <p className="join-description">이 모임은 소셜 로그인으로 참여해요.</p>}
              <SocialLogin link={user?.authMethod === 'LOGIN_ID' && user.roomId === currentInvite.roomId && !user.hasGoogle && !user.hasNaver} />
            </> : <form className="stack-form" onSubmit={join}>
              <label>닉네임
                <input value={nickname} onChange={(event) => setNickname(event.target.value)} autoComplete="nickname" minLength={2} maxLength={20} required placeholder="2~20자" />
                <span className="hint">참여 후에는 바꿀 수 없어요.</span>
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="primary-button" disabled={busy}>{busy ? '확인 중…' : '모임 참여하기'}</button>
            </form>}
            {closed && currentInvite.participantAuthLevel === 'STRICT' && <details className="join-help join-result-access">
              <summary>기존 개최자 아이디로 결과 보기</summary>
              <AccountPanel code={currentInvite.code} allowRegister={false} />
            </details>}
          </div>
        </section> : <section className="form-card entry-card">
          <EntryHeading><h1>모임 초대</h1></EntryHeading>
          <div className="entry-content">
            {error ? <>
              <p className="form-error" role="alert">{error}</p>
              <button type="button" className="secondary-button" onClick={() => setRetry((value) => value + 1)}>다시 확인</button>
            </> : <p role="status">{checking || loading ? '초대 정보를 확인하고 있어요…' : '모임방을 불러오고 있어요…'}</p>}
          </div>
        </section>}
        <Link className="join-other-code" to="/join">다른 코드로 입장하기</Link>
      </>}
    </div>
  </Layout>;
}
