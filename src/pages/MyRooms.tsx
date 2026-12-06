import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage, isSocialAuth } from '../api/client';
import type { Room, RoomMe } from '../api/client';
import { useAuth } from '../auth';
import { Layout } from '../components/Layout';
import { SocialLogin } from '../components/SocialLogin';
import { LegacyIdentities } from '../components/LegacyIdentities';
import { formatDate } from '../components/RoomFields';
import { readRecentRooms, recordRoomVisit } from '../recent-rooms';

type MyRoom = Pick<Room, 'id' | 'title' | 'status' | 'expiresAt'> & { role: RoomMe['role'] };
type ListedRoom = MyRoom & { href: string; visitedAt?: number };
type SocialRooms = { userId: string; rooms: MyRoom[]; error?: string };

const visitDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function RoomRow({ room }: { room: ListedRoom }) {
  const closed = room.status === 'CLOSED';
  return <article className="my-room-row">
    <div>
      <h3>{room.title}</h3>
      <p>{room.role === 'OWNER' ? '개최자' : '참여자'} · {closed ? '마감' : '진행 중'}</p>
      {room.visitedAt !== undefined ? <p>최근 입장 <time dateTime={new Date(room.visitedAt).toISOString()}>{visitDate.format(room.visitedAt)}</time></p>
        : <p>마감 {formatDate(room.expiresAt)}</p>}
    </div>
    <Link className="secondary-button" to={room.href}>{closed ? '결과 보기' : '다시 입장'}</Link>
  </article>;
}

export function MyRooms() {
  const { user, loading, naverEnabled } = useAuth();
  const [recent, setRecent] = useState(() => readRecentRooms());
  const [socialRooms, setSocialRooms] = useState<SocialRooms | null>(null);
  const socialUserId = isSocialAuth(user?.authMethod) ? user?.id : undefined;
  const unlinkedProvider = !user?.hasGoogle ? 'google' : naverEnabled && !user.hasNaver ? 'custom:naver' : undefined;
  const loginRoomId = user?.authMethod === 'LOGIN_ID' ? user.roomId : null;

  useEffect(() => {
    const sync = () => setRecent(readRecentRooms());
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    if (!loginRoomId || readRecentRooms().some((room) => room.id === loginRoomId)) return;
    const controller = new AbortController();
    api<{ room: Room; isOwner: boolean }>(`/rooms/${loginRoomId}`, { signal: controller.signal }).then(({ room, isOwner }) => {
      if (!controller.signal.aborted) setRecent(recordRoomVisit(room, isOwner ? 'OWNER' : 'PARTICIPANT'));
    }).catch(() => {});
    return () => controller.abort();
  }, [loginRoomId]);

  useEffect(() => {
    if (!socialUserId) return;
    const controller = new AbortController();
    api<{ rooms: MyRoom[] }>('/me/rooms', { signal: controller.signal }).then(({ rooms }) => {
      if (!controller.signal.aborted) setSocialRooms({ userId: socialUserId, rooms });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setSocialRooms({ userId: socialUserId, rooms: [], error: errorMessage(error) });
    });
    return () => controller.abort();
  }, [socialUserId]);

  const socialList = socialUserId && socialRooms?.userId === socialUserId ? socialRooms : null;
  const roomsById = new Map(socialList?.rooms.map((room) => [room.id, room]));
  const now = Date.now();
  const recentList: ListedRoom[] = recent.flatMap((entry) => {
    if (Date.parse(entry.availableUntil) <= now) return [];
    const socialRoom = roomsById.get(entry.id);
    if (socialRoom) return [{ ...socialRoom, href: `/rooms/${socialRoom.id}`, visitedAt: entry.visitedAt }];
    if (entry.kind === 'STRICT') return [];
    const status = entry.status === 'CLOSED' || Date.parse(entry.expiresAt) <= now ? 'CLOSED' : 'OPEN';
    return [{ ...entry, status, href: `/join/${entry.inviteCode}?mode=login` }];
  });
  const recentIds = new Set(recentList.map((room) => room.id));
  const otherSocialRooms = socialList?.rooms.filter((room) => !recentIds.has(room.id)) ?? [];

  return <Layout>
    <div className="flow-heading"><h1>내 모임 보기</h1></div>
    <LegacyIdentities />
    <div className="my-rooms-sections">
      <section className="form-card" aria-labelledby="recent-rooms-heading">
        <div className="my-rooms-heading">
          <div><h2 id="recent-rooms-heading">최근 입장한 모임</h2><p className="hint">이 브라우저에서 최근에 열어본 방이에요.</p></div>
          <Link className="text-button" to="/join">코드로 입장</Link>
        </div>
        {recentList.length ? recentList.map((room) => <RoomRow key={room.id} room={room} />)
          : <p className="my-rooms-empty">아직 최근 입장 기록이 없어요.</p>}
      </section>
      {loading || (socialUserId && !socialList) ? <p role="status">계정으로 참여한 모임을 확인하고 있어요…</p>
        : socialList?.error ? <p role="alert" className="form-error">{socialList.error}</p>
        : socialList ? (otherSocialRooms.length > 0 || socialList.rooms.length === 0) && <section className="form-card" aria-labelledby="social-rooms-heading">
          <h2 id="social-rooms-heading">계정으로 참여한 모임</h2>
          {otherSocialRooms.length ? otherSocialRooms.map((room) => <RoomRow key={room.id} room={{ ...room, href: `/rooms/${room.id}` }} />)
            : <p className="my-rooms-empty">계정으로 참여한 모임이 없어요.</p>}
        </section>
        : user?.authMethod !== 'GUEST_LEGACY' && <section className="form-card" aria-labelledby="social-rooms-heading">
          <h2 id="social-rooms-heading">소셜 로그인으로 내 모임 찾기</h2>
          <SocialLogin />
        </section>}
      {socialUserId && unlinkedProvider && <section className="form-card" aria-labelledby="account-link-heading">
        <h2 id="account-link-heading">다른 로그인 연결</h2>
        <p className="hint">계정을 연결하면 두 로그인 방식으로 같은 모임을 열 수 있어요.</p>
        <SocialLogin link only={unlinkedProvider} />
      </section>}
    </div>
  </Layout>;
}
