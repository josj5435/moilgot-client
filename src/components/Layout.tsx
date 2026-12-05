import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '../auth';
import { errorMessage } from '../api/client';
import { Brand } from './Brand';

export function Layout({ children, wide = false, joining = false }: { children: ReactNode; wide?: boolean; joining?: boolean }) {
  const { user, logout, error: authError } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [confirmLogout, setConfirmLogout] = useState(false);
  async function leave() {
    if (user?.authMethod === 'GUEST_LEGACY' && !confirmLogout) { setConfirmLogout(true); return; }
    try { await logout(); setConfirmLogout(false); navigate('/'); } catch (error) { setError(errorMessage(error)); }
  }
  return <div className={`page flow-page ${wide ? 'wide-page' : ''}`}>
    <header className="site-header"><Brand /><nav className="header-nav">
      {joining ? <Link className="header-action rooms-action" to="/my-rooms">내 모임</Link> : <Link className="header-action join-action" to="/join">코드로 입장</Link>}
      {user && <button className="header-action logout-action" onClick={leave}>로그아웃</button>}
    </nav></header>
    {confirmLogout && <div className="notice" role="alert">게스트 로그아웃 후에는 같은 닉네임과 참여 기록을 복원할 수 없어요. 계정을 연결하면 기록을 유지할 수 있습니다.<div className="inline-actions"><button onClick={leave}>로그아웃 확인</button><button onClick={() => setConfirmLogout(false)}>취소</button></div></div>}
    {(error || authError) && <p className="form-error" role="alert">{error || authError}</p>}
    <main className="flow-main">{children}</main><footer><span>모일곳</span><p>좋은 만남의 시작, 함께 고른 장소.</p></footer>
  </div>;
}
