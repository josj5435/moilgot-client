import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, errorMessage } from '../api/client';
import type { Candidate, Coordinates, PlaceSelection, Room, RoomMe } from '../api/client';

export function CandidateForm({ room, me, position, searchAvailable, onClose, onCreated, onRefresh }:
  { room: Room; me: RoomMe; position: Coordinates | null; searchAvailable: boolean; onClose: () => void;
    onCreated: (candidate: Candidate) => void; onRefresh: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<'place' | 'address'>('place');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceSelection[]>([]);
  const [page, setPage] = useState(1), [isEnd, setIsEnd] = useState(true);
  const [selection, setSelection] = useState<PlaceSelection | null>(null);
  const [placeName, setPlaceName] = useState(''), [detail, setDetail] = useState(''), [reason, setReason] = useState('');
  const [anonymous, setAnonymous] = useState(room.anonymityPolicy === 'REQUIRED');
  const [searching, setSearching] = useState(false), [saving, setSaving] = useState(false);
  const [error, setError] = useState(''), [searchError, setSearchError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const submitted = useRef<{ serialized: string; id: string } | null>(null);
  const searchedQuery = useRef('');
  useEffect(() => {
    const element = dialog.current; const previous = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => { controller.current?.abort(); element?.close(); previous?.focus(); };
  }, []);
  useEffect(() => {
    if (room.anonymityPolicy !== 'OPTIONAL') setAnonymous(room.anonymityPolicy === 'REQUIRED');
  }, [room.anonymityPolicy]);
  async function search(nextPage = 1) {
    const term = nextPage === 1 ? query.trim() : searchedQuery.current;
    if (!term) return;
    controller.current?.abort(); const active = new AbortController(); controller.current = active;
    setSearching(true); setSearchError(''); setHasSearched(false);
    const params = new URLSearchParams({ roomId: room.id, query: term, page: String(nextPage) });
    if (position && kind === 'place') { params.set('latitude', String(position.latitude)); params.set('longitude', String(position.longitude)); }
    try {
      const result = await api<{ items: PlaceSelection[]; page: number; isEnd: boolean }>(`/${kind === 'place' ? 'places' : 'addresses'}/search?${params}`, { signal: active.signal });
      if (!active.signal.aborted) { setResults(result.items); setPage(result.page); setIsEnd(result.isEnd); searchedQuery.current = term; setHasSearched(true); }
    } catch (error) { if (!active.signal.aborted) setSearchError(errorMessage(error)); }
    finally { if (!active.signal.aborted) setSearching(false); }
  }
  function choose(item: PlaceSelection) { setSelection(item); setPlaceName(item.placeName ?? ''); setDetail(''); setError(''); }
  async function save(event: FormEvent) {
    event.preventDefault(); if (!selection || saving) return;
    const fields = { selectionToken: selection.selectionToken, addressDetail: detail, placeName, recommendationReason: reason,
      isAnonymous: anonymous, settingsVersion: room.version };
    const serialized = JSON.stringify(fields);
    if (submitted.current?.serialized !== serialized) submitted.current = { serialized, id: crypto.randomUUID() };
    setSaving(true); setError('');
    try {
      const result = await api<{ candidate: Candidate }>(`/rooms/${room.id}/candidates`, { method: 'POST', body: { ...fields, clientRequestId: submitted.current.id } });
      if (result.candidate.deleted) { submitted.current = null; setError('이 요청으로 등록한 장소는 이미 삭제되었어요. 다시 등록하려면 등록 버튼을 눌러 주세요.'); await onRefresh(); return; }
      onCreated(result.candidate);
    } catch (error) {
      setError(errorMessage(error));
      if (error instanceof ApiError && error.code === 'LOCATION_SELECTION_EXPIRED') { setSelection(null); setResults([]); }
      await onRefresh().catch(() => {});
    } finally { setSaving(false); }
  }
  return <dialog ref={dialog} className="place-dialog" onCancel={(event) => { if (saving) event.preventDefault(); else onClose(); }}>
    <header className="dialog-heading"><div><span className="eyebrow">우리 모임의 다음 장소</span><h2>장소 추천하기</h2><p>현재 {me.currentCandidateCount}개 등록 · {me.remainingSuggestions}개 더 추천할 수 있어요</p></div><button aria-label="등록 창 닫기" className="info-close" disabled={saving} onClick={onClose}>×</button></header>
    {!searchAvailable && <p className="notice" role="status">카카오 REST API 키가 설정되지 않아 장소·주소 검색을 사용할 수 없어요. 키를 설정하면 주소를 선택해 추천할 수 있습니다.</p>}
    <fieldset disabled={saving || !me.canContribute} className="place-form-fields">
      <div className="segmented">{(['place', 'address'] as const).map((value) => <button type="button" aria-pressed={kind === value} key={value} onClick={() => { controller.current?.abort(); setSearching(false); setKind(value); setResults([]); setSelection(null); setIsEnd(true); setSearchError(''); setHasSearched(false); }}>{value === 'place' ? '장소 이름으로 검색' : '주소로 검색'}</button>)}</div>
      <form className="search-form" onSubmit={(event) => { event.preventDefault(); void search(); }}><label htmlFor="place-search">{kind === 'place' ? '장소 이름 또는 키워드' : '도로명·지번 주소'}</label><div><input id="place-search" value={query} maxLength={100} required onChange={(event) => { controller.current?.abort(); setSearching(false); setQuery(event.target.value); setResults([]); setIsEnd(true); setHasSearched(false); }} placeholder={kind === 'place' ? '예: 성수 카페' : '예: 서울 중구 세종대로 110'} /><button className="primary-button" disabled={searching || !searchAvailable}>{searching ? '검색 중…' : '검색'}</button></div></form>
      {searchError && <p className="form-error" role="alert">{searchError}</p>}
      {results.length > 0 && <div className="search-results" aria-label="주소 선택 결과">{results.map((item, index) => <button type="button" key={`${item.selectionToken}-${index}`} className={selection?.selectionToken === item.selectionToken ? 'selected' : ''} onClick={() => choose(item)}><strong>{item.placeName || item.address}</strong><span>{item.address}</span>{item.categoryName && <small>{item.categoryName}</small>}</button>)}</div>}
      {!searching && hasSearched && !results.length && !searchError && <p className="hint">검색 결과가 없어요. 주소나 다른 검색어를 입력해 주세요.</p>}
      {results.length > 0 && <div className="search-pagination"><button type="button" className="text-button" disabled={searching || page <= 1} onClick={() => void search(page - 1)}>이전</button><span>{page}페이지</span><button type="button" className="text-button" disabled={searching || isEnd || page >= 45} onClick={() => void search(page + 1)}>다음</button></div>}
      <form className="stack-form candidate-register-form" onSubmit={save}>
        <label>선택한 주소 <span className="required-mark">필수</span><input value={selection?.address ?? ''} readOnly placeholder="검색 결과에서 주소를 선택해 주세요" /><span className="hint">선택한 주소의 좌표로 지도에 표시합니다.</span></label>
        <div className="field-row"><label>상세 주소 <input maxLength={200} value={detail} onChange={(event) => setDetail(event.target.value)} placeholder="층·호수 등 (선택)" /></label><label>장소 이름 <input maxLength={100} value={placeName} onChange={(event) => setPlaceName(event.target.value)} placeholder="선택" /></label></div>
        <label>추천 이유<textarea value={reason} maxLength={1000} rows={3} onChange={(event) => setReason(event.target.value)} placeholder="이곳을 추천하는 이유를 알려주세요 (선택)" /></label>
        <div className="anonymity-control"><div><strong>익명으로 추천</strong><p className="hint">{room.anonymityPolicy === 'OPTIONAL' ? '이 후보에서 닉네임을 숨길 수 있어요.' : room.anonymityPolicy === 'REQUIRED' ? '이 방은 익명 추천이 의무예요.' : '이 방은 닉네임을 공개해요.'}</p></div><button type="button" className="toggle" role="switch" aria-label="익명으로 추천" aria-checked={anonymous} disabled={room.anonymityPolicy !== 'OPTIONAL'} onClick={() => setAnonymous((value) => !value)}><span /></button></div>
        {!anonymous && <label>추천인 이름<input readOnly value={me.nickname ?? ''} /><span className="hint">처음 정한 닉네임을 사용하며 변경할 수 없습니다.</span></label>}
        {!me.canContribute && <p className="form-error">현재 이 방에서 등록할 수 없어요. 인증 또는 마감 상태를 확인해 주세요.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button full-button" disabled={!selection || saving || !me.canContribute || me.remainingSuggestions < 1}>{saving ? '등록 중…' : '이 장소 추천하기'}</button>
      </form>
    </fieldset>
  </dialog>;
}
