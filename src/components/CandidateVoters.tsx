import { useEffect, useId, useRef, useState } from 'react';
import { api, errorMessage } from '../api/client';
import type { Candidate, CandidateVoters, Room } from '../api/client';

export function VotersButton({ candidate, isPublic, onClick }: { candidate: Candidate; isPublic: boolean; onClick: () => void }) {
  const label = isPublic ? '투표자 보기' : '투표자 비공개';
  return <button type="button" className="voters-button" disabled={!isPublic} aria-label={`${candidate.placeName || candidate.address} ${label}`} onClick={onClick}>{label}</button>;
}

export function CandidateVotersDialog({ room, candidate, onClose }: { room: Room; candidate: Candidate; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [data, setData] = useState<CandidateVoters | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const isPublic = room.voteVisibility === 'PUBLIC';
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  useEffect(() => {
    setData(null); setError('');
    if (!isPublic) return;
    const controller = new AbortController();
    let running = false;
    async function load() {
      if (running) return;
      running = true;
      try {
        const result = await api<CandidateVoters>(`/rooms/${room.id}/candidates/${candidate.id}/voters`, { signal: controller.signal });
        if (!controller.signal.aborted) { setData(result); setError(''); }
      } catch (reason) {
        if (!controller.signal.aborted) { setData(null); setError(errorMessage(reason)); }
      } finally { running = false; }
    }
    void load();
    const interval = window.setInterval(() => { if (!document.hidden) void load(); }, 5000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [room.id, candidate.id, isPublic, retry]);
  return <dialog ref={dialog} className="place-dialog voters-dialog" aria-labelledby={titleId} onCancel={onClose}>
    <div className="dialog-heading"><h2 id={titleId}>투표자 목록</h2><p>{candidate.placeName || candidate.address}</p><button type="button" className="info-close" aria-label="투표자 목록 닫기" onClick={onClose}>×</button></div>
    {!isPublic ? <p className="notice" role="status">방 설정이 비공개로 변경되어 투표자 닉네임을 숨겼어요.</p>
      : error ? <div className="notice"><p className="form-error" role="alert">{error}</p><button type="button" className="secondary-button" onClick={() => setRetry(value => value + 1)}>다시 확인</button></div>
      : !data ? <p className="hint" role="status">투표자를 불러오고 있어요…</p>
      : <div className="voter-groups">{([['추천', data.upVoters], ['비추천', data.downVoters]] as const).map(([label, names]) => <section className="voter-group" key={label}><h3>{label} <span>{names.length}명</span></h3>{names.length ? <ul>{names.map(name => <li key={name}>{name}</li>)}</ul> : <p className="hint">아직 투표자가 없어요.</p>}</section>)}</div>}
    <p className="hint">이 방의 닉네임만 표시하며 취소한 투표는 제외합니다.</p>
    <div className="inline-actions"><button type="button" className="secondary-button" onClick={onClose}>닫기</button></div>
  </dialog>;
}
