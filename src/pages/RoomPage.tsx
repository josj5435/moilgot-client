import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorMessage, isSocialAuth } from '../api/client';
import type { Room, RoomMe } from '../api/client';
import { useAuth } from '../auth';
import { Layout } from '../components/Layout';
import { AUTH_DESCRIPTIONS, anonymityLabel, formatDate } from '../components/RoomFields';
import { SocialLogin } from '../components/SocialLogin';
import { RoomPlaces } from '../components/RoomPlaces';
import { RoomResult } from '../components/RoomResult';
import { LegacyIdentities } from '../components/LegacyIdentities';
import { RoomIdentity } from '../components/RoomIdentity';
import { recordRoomVisit } from '../recent-rooms';

export function RoomPage() {
  const { roomId } = useParams();
  const { user, loading } = useAuth();
  const hasSocialAccount = user?.hasGoogle || user?.hasNaver;
  const [room, setRoom] = useState<Room | null>(null);
  const [me, setMe] = useState<RoomMe | null>(null);
  const [count, setCount] = useState(0);
  const [error, setError] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [retry, setRetry] = useState(0);
  const currentVisit = useRef<{ roomId: string; userId: string | undefined; at: number } | null>(null);
  const refreshRoom = useCallback(() => setRetry((value) => value + 1), []);
  useEffect(() => { setRoom(null); setMe(null); }, [roomId, user?.id]);
  useEffect(() => {
    if (loading || !roomId) return;
    let active = true;
    let running = false;
    const controller = new AbortController();
    setError('');
    async function load() {
      if (running) return;
      running = true;
      try {
        const [data, membership] = await Promise.all([
          api<{ room: Room; participantCount: number }>(`/rooms/${roomId}`, { signal: controller.signal }),
          api<RoomMe>(`/rooms/${roomId}/me`, { signal: controller.signal }),
        ]);
        if (active) {
          setRoom(data.room); setCount(data.participantCount); setMe(membership); setError('');
          if (currentVisit.current?.roomId !== data.room.id || currentVisit.current.userId !== user?.id) {
            currentVisit.current = { roomId: data.room.id, userId: user?.id, at: Date.now() };
          }
          recordRoomVisit(data.room, membership.role, currentVisit.current.at);
        }
      } catch (error) { if (active) { setRoom(null); setMe(null); setError(errorMessage(error)); } }
      finally { running = false; }
    }
    void load();
    const interval = window.setInterval(() => { if (!document.hidden) void load(); }, 5000);
    return () => { active = false; controller.abort(); window.clearInterval(interval); };
  }, [roomId, user?.id, user?.authMethod,user?.roomId, loading, retry]);
  async function copyLink() {
    if (!room) return;
    try { await navigator.clipboard.writeText(`${window.location.origin}/join/${room.inviteCode}`); setShareMessage('초대 링크를 복사했어요.'); }
    catch { setShareMessage('복사하지 못했어요. 아래 주소를 선택해 복사해 주세요.'); }
  }
  async function share() {
    if (!room || !navigator.share) return;
    try { await navigator.share({ title: room.title, text: '함께 만날 장소를 골라요.', url: `${window.location.origin}/join/${room.inviteCode}` }); }
    catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setShareMessage('공유 창을 열지 못했어요. 링크를 복사해 주세요.'); }
  }
  return <Layout wide>{error ? <div className="form-card"><h1>모임방을 확인해 주세요</h1><LegacyIdentities/><p className="form-error" role="alert">{error}</p><button className="secondary-button" onClick={() => setRetry((value) => value + 1)}>다시 확인</button> <Link to="/join">초대 코드로 돌아가기</Link></div> : !room || !me ? <p role="status">모임방을 불러오고 있어요…</p> : room.status === 'CLOSED' ? <section className="form-card result-page"><span className="pill">마감 완료</span><h1>{room.title}</h1><p>생성자 인증을 확인했습니다. 결과 조회는 {formatDate(room.retentionExpiresAt)}까지 가능합니다.</p><RoomResult roomId={room.id} /></section> : <>
    <div className="room-heading"><div><div className="room-heading-meta"><span className="pill">모집 중</span><span className="room-host">개최자 <strong>{room.ownerNickname}</strong></span></div><h1>{room.title}</h1><p>{me.nickname}님, 함께 만날 장소를 골라요.</p></div>{me.role === 'OWNER' && <Link className="secondary-button settings-button" to={`/rooms/${room.id}/settings`}>방 설정</Link>}</div>
    <RoomPlaces key={room.id} room={room} me={me} onRefresh={refreshRoom}>
      <details className="dashboard-section dashboard-settings" open={!me.canContribute}>
        <summary><span>모임 정보·초대</span>{!me.canContribute && <small>참여 인증 필요</small>}</summary>
        <div className="dashboard-settings-content">
          <section className="dashboard-section"><small>우리 모임의 초대 코드</small><strong className="invite-code">{room.inviteCode}</strong><div className="inline-actions"><button className="primary-button" onClick={copyLink}>링크 복사</button>{typeof navigator.share === 'function' && <button className="secondary-button" onClick={share}>공유</button>}</div><input className="share-url" aria-label="초대 링크" readOnly value={`${window.location.origin}/join/${room.inviteCode}`} onFocus={(event) => event.target.select()} /><p className="hint" role="status">{shareMessage}</p></section>
          <section className="dashboard-section"><h2>모임 정보</h2>{isSocialAuth(user?.authMethod) && room.participantAuthLevel === 'LENIENT' && <RoomIdentity roomId={room.id} username={me.username} onConnected={refreshRoom}/>}<dl className="details"><div><dt>참여자</dt><dd>{count}명</dd></div><div><dt>나의 닉네임</dt><dd>{me.nickname}</dd></div><div><dt>추천인 익명화</dt><dd>{anonymityLabel[room.anonymityPolicy]}</dd></div><div><dt>장소 제한</dt><dd>1인당 현재 {room.suggestionLimit}개</dd></div></dl><p className="hint">닉네임은 이 방에서 변경할 수 없습니다.</p>{room.reason && <div className="room-reason"><small>모임을 여는 이유</small><p>{room.reason}</p></div>}</section>
          <section className="dashboard-section"><h2>{room.participantAuthLevel === 'STRICT' ? '엄격 · 소셜 인증' : '관대 · 아이디 참여'}</h2><p className="hint">{AUTH_DESCRIPTIONS[room.participantAuthLevel]}</p>{!me.canContribute && <div className="notice"><p>{hasSocialAccount ? '기존 기록으로 참여하려면 연결한 소셜 계정으로 로그인해 주세요.' : '방이 엄격으로 변경되어 소셜 계정 연결이 필요해요. 기존 닉네임과 기록은 유지돼요.'}</p><SocialLogin link={!hasSocialAccount} allowSeparateLogin={user?.authMethod === 'GUEST_LEGACY'} /></div>}{me.role === 'OWNER' && me.canContribute && user?.authMethod === 'LOGIN_ID' && !hasSocialAccount && <details><summary>생성자 계정에 소셜 로그인 연결</summary><p className="hint">소셜 계정을 연결하면 같은 개최자 권한으로 다시 로그인할 수 있어요.</p><SocialLogin link /></details>}</section>
        </div>
      </details>
    </RoomPlaces>
    </>}
  </Layout>;
}
