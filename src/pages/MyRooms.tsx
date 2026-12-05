import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import type { Room, RoomMe } from '../api/client';
import { useAuth } from '../auth';
import { Layout } from '../components/Layout';
import { GoogleButton } from '../components/GoogleButton';
import { LegacyIdentities } from '../components/LegacyIdentities';
import { formatDate } from '../components/RoomFields';
import { readRecentRooms, recordRoomVisit } from '../recent-rooms';

type MyRoom = Pick<Room, 'id' | 'title' | 'status' | 'expiresAt'> & { role: RoomMe['role'] };
type ListedRoom = MyRoom & { href: string; visitedAt?: number };
type GoogleRooms = { userId: string; rooms: MyRoom[]; error?: string };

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
  const { user, loading } = useAuth();
  const [recent, setRecent] = useState(() => readRecentRooms());
  const [googleRooms, setGoogleRooms] = useState<GoogleRooms | null>(null);
  const googleUserId = user?.authMethod === 'GOOGLE' ? user.id : undefined;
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
    if (!googleUserId) return;
    const controller = new AbortController();
    api<{ rooms: MyRoom[] }>('/me/rooms', { signal: controller.signal }).then(({ rooms }) => {
      if (!controller.signal.aborted) setGoogleRooms({ userId: googleUserId, rooms });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setGoogleRooms({ userId: googleUserId, rooms: [], error: errorMessage(error) });
    });
    return () => controller.abort();
  }, [googleUserId]);

  const googleList = googleUserId && googleRooms?.userId === googleUserId ? googleRooms : null;
  const roomsById = new Map(googleList?.rooms.map((room) => [room.id, room]));
  const now = Date.now();
  const recentList: ListedRoom[] = recent.flatMap((entry) => {
    if (Date.parse(entry.availableUntil) <= now) return [];
    const googleRoom = roomsById.get(entry.id);
    if (googleRoom) return [{ ...googleRoom, href: `/rooms/${googleRoom.id}`, visitedAt: entry.visitedAt }];
    if (entry.kind === 'STRICT') return [];
    const status = entry.status === 'CLOSED' || Date.parse(entry.expiresAt) <= now ? 'CLOSED' : 'OPEN';
    return [{ ...entry, status, href: `/join/${entry.inviteCode}?mode=login` }];
  });
  const recentIds = new Set(recentList.map((room) => room.id));
  const otherGoogleRooms = googleList?.rooms.filter((room) => !recentIds.has(room.id)) ?? [];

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
      {loading || (googleUserId && !googleList) ? <p role="status">구글로 참여한 모임을 확인하고 있어요…</p>
        : googleList?.error ? <p role="alert" className="form-error">{googleList.error}</p>
        : googleList ? (otherGoogleRooms.length > 0 || googleList.rooms.length === 0) && <section className="form-card" aria-labelledby="google-rooms-heading">
          <h2 id="google-rooms-heading">구글로 참여한 모임</h2>
          {otherGoogleRooms.length ? otherGoogleRooms.map((room) => <RoomRow key={room.id} room={{ ...room, href: `/rooms/${room.id}` }} />)
            : <p className="my-rooms-empty">구글로 참여한 모임이 없어요.</p>}
        </section>
        : user?.authMethod !== 'GUEST_LEGACY' && <section className="form-card" aria-labelledby="google-rooms-heading">
          <h2 id="google-rooms-heading">구글로 참여한 모임 찾기</h2>
          <GoogleButton />
        </section>}
    </div>
  </Layout>;
}
