import { memo, useEffect, useState } from 'react';
import { formatDate } from './RoomFields';

export const RoomCountdown = memo(function RoomCountdown({ expiresAt, serverOffset }: { expiresAt: string; serverOffset: number }) {
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    setClock(Date.now());
    const interval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [expiresAt, serverOffset]);

  const remainingSeconds = Math.max(0, Math.ceil((Date.parse(expiresAt) - clock - serverOffset) / 1000));
  const days = Math.floor(remainingSeconds / 86400);
  const hours = Math.floor((remainingSeconds % 86400) / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;
  const remainingLabel = remainingSeconds === 0 ? '마감되었습니다' : `${days ? `${days}일 ` : ''}${String(hours).padStart(2, '0')}시간 ${String(minutes).padStart(2, '0')}분 ${String(seconds).padStart(2, '0')}초`;

  return <section className={`dashboard-section countdown-section ${remainingSeconds <= 10800 ? 'urgent' : remainingSeconds <= 86400 ? 'soon' : ''}`}>
    <small>추천·투표 마감까지</small><strong aria-live="off">{remainingLabel}</strong><span>마감 {formatDate(expiresAt)}</span>
    {remainingSeconds <= 10800 && remainingSeconds > 0 && <p>곧 마감돼요. 마음에 드는 장소에 투표해 주세요.</p>}
  </section>;
});
