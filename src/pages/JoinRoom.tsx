import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import type { Invite } from '../api/client';
import { useAuth } from '../auth';
import { Layout } from '../components/Layout';
import { AccountPanel } from '../components/AccountPanel';
import { GoogleButton } from '../components/GoogleButton';
import { LegacyIdentities } from '../components/LegacyIdentities';
import { AUTH_DESCRIPTIONS, formatDate } from '../components/RoomFields';

export function JoinRoom() {
  const { code } = useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [inputCode, setInputCode] = useState(code ?? '');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!code || loading) return;
    const controller = new AbortController();
    setChecking(true); setError(''); setInvite(null);
    api<Invite>(`/invites/${encodeURIComponent(code.toUpperCase())}`, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setInvite(result);
        if (result.roomId && (result.isOwner || !result.requiresGoogle)) navigate(`/rooms/${result.roomId}`, { replace: true });
      }).catch((error: unknown) => { if (!controller.signal.aborted) setError(errorMessage(error)); })
      .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [code, loading, user?.id, user?.authMethod,user?.roomId, retry, navigate]);
  function lookup(event: FormEvent) { event.preventDefault(); navigate(`/join/${inputCode.trim().toUpperCase()}`); }
  async function join(event: FormEvent) {
    event.preventDefault(); if (!invite) return;
    setBusy(true); setError('');
    try {
      const result = await api<{ roomId: string }>('/rooms/join', { method: 'POST', body: { code: invite.code, ...(invite.nickname ? {} : { nickname }) } });
      navigate(`/rooms/${result.roomId}`);
    } catch (error) { setError(errorMessage(error)); } finally { setBusy(false); }
  }
  return <Layout><div className="flow-heading"><p className="eyebrow">YOU'RE INVITED</p><h1>{invite?.status === 'CLOSED' ? '모임이 마감되었어요' : '우리 모임으로 오세요'}</h1><p>다섯 글자 초대 코드로 함께할 수 있어요.</p></div>
    {!code ? <form className="form-card stack-form compact-card" onSubmit={lookup}><label>초대 코드<input className="code-input" value={inputCode} onChange={(event) => setInputCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} maxLength={5} minLength={5} pattern="[A-Z0-9]{5}" required autoCapitalize="characters" autoComplete="off" placeholder="A7K2Q" /></label><button className="primary-button">모임방 찾기</button></form> : <>
      {(checking || loading) && <p role="status">초대 정보를 확인하고 있어요…</p>}
      <LegacyIdentities/>
      {user?.authMethod!=='GUEST_LEGACY'&&invite&&<section className="form-card compact-card"><span className="pill">{invite.code}</span><h2>{invite.title??'마감된 모임'}</h2>{invite.expiresAt&&<p className="hint">마감 {formatDate(invite.expiresAt)}</p>}
        <p className="hint">{AUTH_DESCRIPTIONS[invite.participantAuthLevel!]}</p>
        {invite.status==='CLOSED'&&<p>개최자만 마감 후 7일 동안 결과를 확인할 수 있어요.</p>}
        {invite.participantAuthLevel==='LENIENT'?<AccountPanel code={invite.code} allowRegister={invite.status==='OPEN'}/>:invite.requiresGoogle||invite.status==='CLOSED'?<GoogleButton link={user?.authMethod==='LOGIN_ID'&&user.roomId===invite.roomId}/>:<form className="stack-form" onSubmit={join}><label>최초 닉네임<input value={nickname} onChange={e=>setNickname(e.target.value)} minLength={2} maxLength={20} required/></label><p className="hint">이 방에서 변경할 수 없어요.</p><button className="primary-button" disabled={busy}>모임방 입장</button></form>}
        {invite.status==='CLOSED'&&invite.participantAuthLevel==='STRICT'&&<details><summary>관대 방에서 만든 생성자 아이디가 있나요?</summary><p className="hint">인증 수준을 변경하기 전에 만든 생성자 아이디로도 보존 기간 안에 결과를 볼 수 있어요.</p><AccountPanel code={invite.code} allowRegister={false}/></details>}
      </section>}
      {error && <div className="notice"><p className="form-error" role="alert">{error}</p><button className="text-button" onClick={() => setRetry((value) => value + 1)}>다시 확인</button></div>}
      <p className="hint"><Link to="/join">다른 코드로 입장하기</Link></p>
    </>}
  </Layout>;
}
