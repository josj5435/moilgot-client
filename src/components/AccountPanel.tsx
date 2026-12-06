import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage, isSocialAuth } from '../api/client';
import { useAuth } from '../auth';

export function AccountPanel({ code, allowRegister = true, reenter = false }: { code: string; allowRegister?: boolean; reenter?: boolean }) {
  const { refresh, user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>(allowRegister && !reenter ? 'register' : 'login');
  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const registering = allowRegister && mode === 'register';

  function changeMode(nextMode: 'login' | 'register') {
    setMode(nextMode);
    setError('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<{ roomId: string }>(registering ? '/auth/accounts' : '/auth/login', {
        method: 'POST', body: { code, username, ...(registering ? { nickname } : {}) },
      });
      await refresh();
      navigate(`/rooms/${result.roomId}`);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <section className="join-account" aria-label={allowRegister ? '방 아이디로 참여' : '개최자 아이디로 결과 확인'}>
    {isSocialAuth(user?.authMethod) && <p className="hint">입장하면 이 모임이 현재 소셜 계정의 내 모임에 저장돼요.</p>}
    {allowRegister && <div className="segmented join-methods" role="group" aria-label="참여 방법">
      <button type="button" aria-pressed={registering} disabled={busy} onClick={() => changeMode('register')}>처음 참여</button>
      <button type="button" aria-pressed={!registering} disabled={busy} onClick={() => changeMode('login')}>다시 입장</button>
    </div>}
    <form className="stack-form" onSubmit={submit}>
      <label>{registering ? '방 아이디 만들기' : allowRegister ? '이 방의 아이디' : '개최자 아이디'}
        <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} pattern="[a-zA-Z0-9_]{4,30}" minLength={4} maxLength={30} required placeholder={registering ? '영문·숫자·밑줄 4~30자' : '이 모임에서 사용한 아이디'} />
      </label>
      {registering && <label>닉네임
        <input value={nickname} onChange={(event) => setNickname(event.target.value)} autoComplete="nickname" minLength={2} maxLength={20} required placeholder="2~20자" />
        <span className="hint">참여 후에는 바꿀 수 없어요.</span>
      </label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" disabled={busy}>{busy ? '확인 중…' : registering ? '모임 참여하기' : allowRegister ? '다시 입장하기' : '결과 보기'}</button>
    </form>
    {allowRegister && <details className="join-help">
      <summary>방 아이디 안내</summary>
      <p className="hint">비밀번호 없이 아이디로 입장해요. 다른 사람도 아이디를 알면 같은 기록에 접근할 수 있어요. 아이디는 마감 7일 후 삭제돼요.</p>
    </details>}
  </section>;
}
