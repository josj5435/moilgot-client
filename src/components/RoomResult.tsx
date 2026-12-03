import { useEffect, useState } from 'react';
import { api, errorMessage } from '../api/client';
import type { RoomResult as RoomResultData } from '../api/client';
import { formatDate } from './RoomFields';
import { ResultDelivery } from './ResultDelivery';

export function RoomResult({ roomId }: { roomId: string }) {
  const [result, setResult] = useState<RoomResultData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let running = false;
    let interval: number | null = null;
    const controller = new AbortController();
    async function load() {
      if (running) return;
      running = true;
      try {
        const data = await api<RoomResultData>(`/rooms/${roomId}/results`, { signal: controller.signal });
        if (active) {
          setResult(data); setError('');
          if (data.status === 'READY' && interval !== null) { window.clearInterval(interval); interval = null; }
        }
      } catch (reason) { if (active) setError(errorMessage(reason)); }
      finally { running = false; }
    }
    void load();
    interval = window.setInterval(() => { if (!document.hidden) void load(); }, 5000);
    return () => { active = false; controller.abort(); if (interval !== null) window.clearInterval(interval); };
  }, [roomId]);
  if (error) return <div className="notice"><p className="form-error" role="alert">{error}</p><button className="secondary-button" onClick={() => window.location.reload()}>다시 확인</button></div>;
  if (!result || result.status === 'PROCESSING') return <p role="status">마감 결과를 확정하고 있어요. 잠시 후 자동으로 표시됩니다.</p>;
  const ranked = typeof result.totalUpCount === 'number' && result.totalUpCount > 0;
  const shared = result.candidates.filter((candidate) => candidate.isSelected).length > 1;
  return <div className="room-result">
    <ResultDelivery roomId={roomId} />
    {result.expiresAt && result.finalizedAt && <p className="hint">마감 {formatDate(result.expiresAt)} · 확정 {formatDate(result.finalizedAt)}</p>}
    {ranked && <div className="result-stats"><span>참여자 <strong>{result.participantCount}명</strong></span><span>투표 참여자 <strong>{result.voterCount}명</strong></span><span>후보 <strong>{result.candidateCount}곳</strong></span></div>}
    <h2>추천 장소 결과</h2>
    <div className="result-list">{result.candidates.map((candidate, index) => <article className={`result-card ${candidate.isSelected ? 'selected' : ''}`} key={`${candidate.address}-${index}`}>
      {ranked && <div className="result-card-heading"><strong>{candidate.isSelected ? shared ? '공동 선정' : '선정 장소' : `${candidate.rank}위`}</strong><span>추천 {candidate.upCount} · 비추천 {candidate.downCount}</span></div>}
      <h3><a href={candidate.mapUrl} target="_blank" rel="noopener noreferrer">{candidate.placeName || candidate.address}</a></h3>
      <p>{candidate.address}{candidate.addressDetail && ` · ${candidate.addressDetail}`}</p>
      {candidate.recommendationReason && <p className="result-reason">{candidate.recommendationReason}</p>}
      <small>{candidate.isAnonymous ? '익명 추천' : `${candidate.recommenderName}님의 추천`}</small>
    </article>)}</div>
  </div>;
}
