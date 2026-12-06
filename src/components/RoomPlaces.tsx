import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, errorMessage } from '../api/client';
import type { Candidate, Coordinates, Room, RoomMe } from '../api/client';
import { readAccuratePosition, TARGET_LOCATION_ACCURACY } from '../api/geolocation';
import { CandidateForm } from './CandidateForm';
import { JsonCandidateForm } from './JsonCandidateForm';
import { PlacesMap } from './PlacesMap';
import { VoteControls } from './VoteControls';
import { CandidateVotersDialog, VotersButton } from './CandidateVoters';
import { RoomCountdown } from './RoomCountdown';

const LOCATION_SUCCESS_MESSAGE = '현재 위치를 지도와 검색에 반영했어요.';
const APPROXIMATE_LOCATION_PREFIX = '대략적인 위치를 반영했어요.';

export function RoomPlaces({ room, me, children, onRefresh }: { room: Room; me: RoomMe; children: ReactNode; onRefresh: () => void }) {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [reviewCandidates, setReviewCandidates] = useState<Candidate[]>([]);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [sort, setSort] = useState<'up_desc' | 'up_asc' | 'down_desc' | 'down_asc'>('up_desc');
  const [query, setQuery] = useState('');
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [voteError, setVoteError] = useState('');
  const [pendingVotes, setPendingVotes] = useState<ReadonlyMap<string, Candidate['myVote']>>(() => new Map());
  const [loaded, setLoaded] = useState(false);
  const [{ searchAvailable, jsonImportSupported }, setPlacesConfig] = useState<{ searchAvailable: boolean; jsonImportSupported?: boolean }>({ searchAvailable: false });
  const [register, setRegister] = useState<'manual' | 'json' | null>(null);
  const [deleting, setDeleting] = useState<Candidate | null>(null), [busy, setBusy] = useState(false);
  const [votersId, setVotersId] = useState<string | null>(null);
  const [position, setPosition] = useState<Coordinates | null>(null), [locating, setLocating] = useState(false);
  const [mapCenter, setMapCenter] = useState<Coordinates | null>(null);
  const [locationMessage, setLocationMessage] = useState('');
  const [locationPrompt, setLocationPrompt] = useState<boolean | null>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const stopReadingPosition = useRef<(() => void) | null>(null);
  const mounted = useRef(true);
  const activeRequest = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const requestedVotes = useRef(new Map<string, Candidate['myVote']>());
  const notifiedExpiry = useRef('');
  const [expiredDeadline, setExpiredDeadline] = useState<string | null>(null);
  const serverOffset = useMemo(() => Date.parse(room.serverTime) - Date.now(), [room.serverTime]);
  const canContribute = me.canContribute && expiredDeadline !== room.expiresAt && Date.parse(room.expiresAt) > Date.now() + serverOffset;
  const showVoters = useCallback((candidate: Candidate) => setVotersId(candidate.id), []);
  const load = useCallback(async () => {
    activeRequest.current?.abort();
    const controller = new AbortController(); activeRequest.current = controller;
    const current = ++generation.current;
    try {
      const options = { signal: controller.signal };
      const [result, review] = await Promise.all([
        api<{ candidates: Candidate[] }>(`/rooms/${room.id}/candidates`, options),
        room.candidateReviewRequired ? api<{ candidates: Candidate[] }>(`/rooms/${room.id}/candidates/review`, options) : null,
      ]);
      if (!mounted.current || controller.signal.aborted || current !== generation.current) return;
      setCandidates((previous) => JSON.stringify(previous) === JSON.stringify(result.candidates) ? previous : result.candidates);
      const reviewed = review?.candidates ?? [];
      setReviewCandidates((previous) => JSON.stringify(previous) === JSON.stringify(reviewed) ? previous : reviewed);
      setSelected((previous) => result.candidates.some((candidate) => candidate.id === previous) ? previous : null);
      setVotersId((previous) => result.candidates.some((candidate) => candidate.id === previous) ? previous : null);
      setError(''); setLoaded(true);
    } catch (error) {
      if (!mounted.current || controller.signal.aborted || current !== generation.current) return;
      // Remove stale candidates on expired access or a room closing; do not keep displaying protected results.
      setCandidates([]); setReviewCandidates([]); setSelected(null); setVotersId(null); setError(errorMessage(error)); onRefresh();
    }
  }, [room.id, room.candidateReviewRequired, onRefresh]);
  const latestLoad = useRef(load);
  useEffect(() => {
    // Only the countdown ticks each second; the rest of the room updates once at the deadline.
    const expire = () => {
      setExpiredDeadline(room.expiresAt);
      if (notifiedExpiry.current !== room.expiresAt) {
        notifiedExpiry.current = room.expiresAt;
        onRefresh();
      }
    };
    const delay = Date.parse(room.expiresAt) - Date.now() - serverOffset;
    if (delay <= 0) {
      expire();
      return;
    }
    const timer = window.setTimeout(expire, delay);
    return () => window.clearTimeout(timer);
  }, [room.expiresAt, serverOffset, onRefresh]);
  useEffect(() => {
    mounted.current = true;
    latestLoad.current = load;
    void load();
    const configController = new AbortController();
    api<{ searchAvailable: boolean; jsonImportSupported?: boolean }>('/places/config', { signal: configController.signal })
      .then((data) => { if (mounted.current && !configController.signal.aborted) setPlacesConfig(data); }).catch(() => {});
    const interval = window.setInterval(() => { if (!document.hidden) void load(); }, 5000);
    const resume = () => { if (!document.hidden) { void load(); onRefresh(); } };
    document.addEventListener('visibilitychange', resume); window.addEventListener('online', resume);
    return () => { mounted.current = false; activeRequest.current?.abort(); configController.abort(); window.clearInterval(interval); document.removeEventListener('visibilitychange', resume); window.removeEventListener('online', resume); };
  }, [load, onRefresh]);
  useEffect(() => {
    if (!deleting) return;
    const element = deleteDialog.current; const previous = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => { element?.close(); previous?.focus(); };
  }, [deleting]);
  useEffect(() => {
    const duration = locationMessage === LOCATION_SUCCESS_MESSAGE ? 1500
      : locationMessage.startsWith(APPROXIMATE_LOCATION_PREFIX) ? 4500 : 0;
    if (!duration) return;
    const timer = window.setTimeout(() => setLocationMessage((current) => current === locationMessage ? '' : current), duration);
    return () => window.clearTimeout(timer);
  }, [locationMessage]);
  const readPosition = useCallback((centerMap: boolean) => {
    if (!centerMap && stopReadingPosition.current) return;
    setLocationPrompt(false);
    const geolocation = navigator.geolocation;
    if (!geolocation) {
      if (centerMap) setLocationMessage('이 브라우저에서는 위치를 확인할 수 없어요. 주소 검색으로 참여해 주세요.');
      return;
    }
    stopReadingPosition.current?.();
    if (centerMap) { setLocating(true); setLocationMessage('위치를 확인하고 있어요.'); }
    stopReadingPosition.current = readAccuratePosition(geolocation, ({ coords }) => {
      stopReadingPosition.current = null;
      if (!mounted.current) return;
      const current = { latitude: coords.latitude, longitude: coords.longitude };
      setPosition(current); setLocating(false);
      if (centerMap) {
        setMapCenter(current);
        const accuracy = Math.ceil(coords.accuracy).toLocaleString('ko-KR');
        setLocationMessage(coords.accuracy <= TARGET_LOCATION_ACCURACY ? LOCATION_SUCCESS_MESSAGE
          : `${APPROXIMATE_LOCATION_PREFIX} 추정 오차 반경은 약 ${accuracy} m예요.`);
      }
    }, (error) => {
      stopReadingPosition.current = null;
      if (!mounted.current) return;
      setLocating(false);
      if (error.code === error.PERMISSION_DENIED) {
        setPosition(null);
        setMapCenter(null);
      }
      if (centerMap) setLocationMessage(error.code === error.PERMISSION_DENIED ? '위치 권한이 없어요. 주소로 장소를 검색할 수 있습니다.' : '현재 위치를 확인하지 못했어요. 주소로 검색할 수 있습니다.');
    });
  }, []);
  useEffect(() => () => {
    stopReadingPosition.current?.();
    stopReadingPosition.current = null;
  }, []);
  const locate = useCallback(() => readPosition(true), [readPosition]);
  useEffect(() => {
    if (!navigator.permissions?.query) { setLocationPrompt(true); return; }
    let active = true;
    void navigator.permissions.query({ name: 'geolocation' })
      .then((permission) => {
        if (!active) return;
        if (permission.state === 'granted') readPosition(false);
        else setLocationPrompt(true);
      })
      .catch(() => { if (active) setLocationPrompt(true); });
    return () => { active = false; };
  }, [readPosition]);
  function focusCandidate(candidate: Candidate) {
    setSelected(candidate.id);
    document.getElementById('places-map-canvas')?.dispatchEvent(new CustomEvent('focusCandidate', { detail: candidate.id }));
    if (window.matchMedia('(max-width: 700px)').matches) document.getElementById('places-map-canvas')?.scrollIntoView({ block: 'center', behavior: 'auto' });
  }
  async function refreshAll() { await load(); onRefresh(); }
  const vote = useCallback(async (candidate: Candidate, value: Candidate['myVote']) => {
    if (!canContribute) return;
    const requests = requestedVotes.current;
    const saving = requests.has(candidate.id);
    requests.set(candidate.id, value);
    setPendingVotes(new Map(requests));
    setVoteError('');
    if (saving) return;

    try {
      // Send one write at a time for this candidate and keep the most recent choice visible.
      while (mounted.current) {
        const nextVote = requests.get(candidate.id);
        if (nextVote === undefined) return;
        const result = await api<{ candidateId: string; value: Candidate['myVote']; upCount: number; downCount: number }>(
          `/rooms/${room.id}/candidates/${candidate.id}/vote`, { method: 'PUT', body: { value: nextVote } });
        if (!mounted.current) return;
        // An earlier poll could contain the previous vote. The next scheduled poll can reconcile other changes.
        activeRequest.current?.abort();
        setCandidates((previous) => previous.map((item) => item.id === result.candidateId
          ? { ...item, myVote: result.value, upCount: result.upCount, downCount: result.downCount } : item));
        if (requests.get(candidate.id) === nextVote) return;
      }
    } catch (error) {
      if (!mounted.current) return;
      setVoteError(errorMessage(error));
      void latestLoad.current().then(onRefresh);
    } finally {
      requests.delete(candidate.id);
      if (mounted.current) setPendingVotes(new Map(requests));
    }
  }, [room.id, canContribute, onRefresh]);
  async function remove() {
    if (!deleting || busy) return;
    setBusy(true); setError('');
    try {
      await api(`/rooms/${room.id}/candidates/${deleting.id}`, { method: 'DELETE' });
      setCandidates((previous) => previous.filter((candidate) => candidate.id !== deleting.id));
      setReviewCandidates((previous) => previous.filter((candidate) => candidate.id !== deleting.id));
      if (selected === deleting.id) setSelected(null);
      setDeleting(null); setNotice('장소를 삭제했어요. 다시 추천할 수 있습니다.'); await refreshAll();
    } catch (error) { await refreshAll(); setError(errorMessage(error)); }
    finally { setBusy(false); }
  }
  const visible = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    const count = sort.startsWith('up') ? 'upCount' : 'downCount';
    const direction = sort.endsWith('asc') ? 1 : -1;
    return candidates.filter((candidate) => (scope === 'all' || candidate.isMine) &&
      `${candidate.placeName ?? ''} ${candidate.address} ${candidate.addressDetail ?? ''}`.toLocaleLowerCase().includes(search))
      .map((candidate) => {
        const value = pendingVotes.get(candidate.id);
        if (value === undefined || value === candidate.myVote) return candidate;
        return {
          ...candidate,
          myVote: value,
          upCount: candidate.upCount + Number(value === 'UP') - Number(candidate.myVote === 'UP'),
          downCount: candidate.downCount + Number(value === 'DOWN') - Number(candidate.myVote === 'DOWN'),
        };
      })
      .sort((a, b) => direction * (a[count] - b[count]) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }, [candidates, pendingVotes, scope, query, sort]);
  const votersCandidate = candidates.find(candidate => candidate.id === votersId);
  async function reviewCandidate(candidate: Candidate, decision: 'APPROVED' | 'REJECTED') {
    setReviewing(candidate.id); setNotice('');
    try {
      await api(`/rooms/${room.id}/candidates/${candidate.id}/review`, { method: 'PUT', body: { decision } });
      await refreshAll();
      setNotice(decision === 'APPROVED' ? '후보를 승인했어요. 이제 투표할 수 있습니다.' : '후보를 거절했어요.');
    } catch (cause) {
      await refreshAll();
      setError(errorMessage(cause));
    } finally { setReviewing(null); }
  }
  function candidateCreated(candidate: Candidate) {
    setRegister(null);
    if (candidate.reviewStatus !== 'APPROVED') {
      setNotice(candidate.reviewStatus === 'PENDING' ? '등록했어요. 개최자의 승인을 기다려 주세요.' : '이미 거절된 추천 요청이에요.');
      void refreshAll();
      return;
    }
    setCandidates((previous) => [candidate, ...previous.filter((item) => item.id !== candidate.id)]);
    setScope('all'); setQuery(''); setSelected(candidate.id);
    setNotice('추천 장소를 지도에 추가했어요.');
    void refreshAll().then(() => focusCandidate(candidate));
  }
  return <>
    {locationPrompt && <div className="location-prompt"><div><strong>현재 위치에서 가까운 장소를 찾아볼까요?</strong><p>현재 위치는 장소 검색과 경로 조회 시 카카오맵에 전달되며 모일곳에 저장하지 않아요. 위치를 사용하지 않아도 참여할 수 있어요.</p></div><div className="inline-actions"><button className="secondary-button" onClick={locate}>위치 사용</button><button className="text-button" onClick={() => setLocationPrompt(false)}>나중에</button></div></div>}
    <div className="room-layout places-layout"><aside className="room-dashboard">
      <RoomCountdown expiresAt={room.expiresAt} serverOffset={serverOffset} />
      {children}
      <section className="dashboard-section candidates-section"><div className="candidate-list-heading"><h2>추천 장소 <span>{candidates.length}</span></h2><div className="candidate-register-actions">
        {jsonImportSupported && <button className="secondary-button" disabled={!canContribute || me.remainingSuggestions < 1} onClick={() => { setNotice(''); setRegister('json'); }}>JSON 등록</button>}
        <button className="primary-button" disabled={!canContribute || me.remainingSuggestions < 1} onClick={() => { setNotice(''); setRegister('manual'); }}>+ 등록</button>
      </div></div>
        <p className="hint">내 장소 {me.currentCandidateCount}개 · 추가 등록 가능 {me.remainingSuggestions}개</p>
        <p className="hint vote-visibility-note">투표자 {room.voteVisibility === 'PUBLIC' ? '공개 · 닉네임을 확인할 수 있어요.' : '비공개 · 투표 수만 표시해요.'}</p>
        <div className="segmented"><button aria-pressed={scope === 'all'} onClick={() => setScope('all')}>전체</button><button aria-pressed={scope === 'mine'} onClick={() => setScope('mine')}>내 추천 장소</button></div>
        <label className="candidate-sort">정렬<select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}><option value="up_desc">추천 많은 순</option><option value="up_asc">추천 적은 순</option><option value="down_desc">비추천 많은 순</option><option value="down_asc">비추천 적은 순</option></select></label>
        <label className="candidate-filter">후보 찾기<input value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} placeholder="장소 이름 또는 주소" /></label>
        <p className="hint">표시 {visible.length}개 / 전체 {candidates.length}개</p>
        {error && <p className="form-error" role="alert">{error} <button className="text-button" onClick={() => void refreshAll()}>다시 확인</button></p>}
        {voteError && <p className="form-error" role="alert">{voteError}</p>}
        {notice && <p className="success-message" role="status">{notice}</p>}
        {room.candidateReviewRequired && <details className="candidate-review" open={reviewCandidates.length > 0}>
          <summary>{me.role === 'OWNER' ? '후보 검토' : '내 후보 검토 상태'} · {reviewCandidates.length}개</summary>
          {reviewCandidates.length === 0 && <p className="hint">검토 중이거나 거절된 후보가 없어요.</p>}
          {reviewCandidates.map((candidate) => <article className="candidate-card review-card" key={candidate.id}>
            <div><strong>{candidate.placeName || candidate.address}</strong><p>{candidate.address}{candidate.addressDetail && ` · ${candidate.addressDetail}`}</p>
              {candidate.recommendationReason && <p className="card-reason">{candidate.recommendationReason}</p>}
              <p className="hint">{candidate.reviewStatus === 'PENDING' ? '승인 대기' : '거절'} · {candidate.isAnonymous ? '익명 추천' : `${candidate.recommenderName}님의 추천`}</p></div>
            <div className="candidate-card-actions">
              {me.role === 'OWNER' && candidate.reviewStatus === 'PENDING' && <>
                <button type="button" className="primary-button" disabled={!canContribute || Boolean(reviewing)} onClick={() => void reviewCandidate(candidate, 'APPROVED')}>승인</button>
                <button type="button" className="secondary-button" disabled={!canContribute || Boolean(reviewing)} onClick={() => void reviewCandidate(candidate, 'REJECTED')}>거절</button>
              </>}
              {candidate.isMine && <button type="button" className="text-button delete-link" disabled={!canContribute || Boolean(reviewing)} onClick={() => setDeleting(candidate)}>삭제</button>}
            </div>
          </article>)}
        </details>}
        <div className="candidate-list">{!loaded && !error ? <p className="hint" role="status">추천 장소를 불러오고 있어요…</p> : visible.length === 0 && !error ? <div className="candidates-empty"><span>⌖</span><strong>{scope === 'mine' ? '내 추천 장소가 없어요' : query ? '조건에 맞는 장소가 없어요' : '아직 추천 장소가 없어요'}</strong><p>{query ? '다른 검색어로 찾아보세요.' : '좋은 만남을 위한 첫 장소를 추천해 보세요.'}</p></div> : visible.map((candidate, index) => <article className={`candidate-card ${selected === candidate.id ? 'selected' : ''}`} key={candidate.id}>
          <button className="candidate-card-main" aria-pressed={selected === candidate.id} onClick={() => focusCandidate(candidate)}><span className="candidate-number">{index + 1}</span><div><strong>{candidate.placeName || candidate.address}</strong><p>{candidate.address}{candidate.addressDetail && ` · ${candidate.addressDetail}`}</p>{candidate.recommendationReason && <p className="card-reason">{candidate.recommendationReason}</p>}<small>{candidate.isAnonymous ? '익명 추천' : `${candidate.recommenderName}님의 추천`}{candidate.isMine && ' · 내 장소'}</small></div></button>
          <div className="candidate-card-actions"><VoteControls candidate={candidate} canVote={canContribute} onVote={vote} />
            <VotersButton candidate={candidate} isPublic={room.voteVisibility === 'PUBLIC'} onClick={() => setVotersId(candidate.id)} />
            {candidate.isMine && <button className="text-button delete-link" disabled={!canContribute} onClick={() => { setError(''); setDeleting(candidate); }} aria-label={`${candidate.placeName || candidate.address} 삭제`}>삭제</button>}</div>
        </article>)}</div>
      </section>
    </aside><PlacesMap roomId={room.id} candidates={visible} selected={selected} position={position} mapCenter={mapCenter} onSelect={setSelected} onDelete={canContribute ? setDeleting : undefined}
      votersPublic={room.voteVisibility === 'PUBLIC'} onShowVoters={showVoters}
      onVote={vote} canVote={canContribute} voteError={voteError} onLocate={locate} locating={locating} locationMessage={locationMessage} /></div>
    {register === 'manual' && canContribute && <CandidateForm room={room} me={me} position={position} searchAvailable={searchAvailable} onClose={() => setRegister(null)} onRefresh={refreshAll} onCreated={candidateCreated} />}
    {register === 'json' && canContribute && <JsonCandidateForm room={room} me={me} searchAvailable={searchAvailable} onClose={() => setRegister(null)} onRefresh={refreshAll} />}
    {votersCandidate && <CandidateVotersDialog room={room} candidate={votersCandidate} onClose={() => setVotersId(null)} />}
    {deleting && <dialog ref={deleteDialog} className="confirm-dialog" onCancel={(event) => { if (busy) event.preventDefault(); else setDeleting(null); }}><h2>이 장소를 삭제할까요?</h2><p><strong>{deleting.placeName || deleting.address}</strong></p><p>{deleting.reviewStatus === 'APPROVED' ? '이 장소와 연결된 투표가 목록에서 제외됩니다.' : '이 장소의 검토 상태가 목록에서 사라집니다.'}</p><div className="inline-actions"><button className="secondary-button" disabled={busy} onClick={() => setDeleting(null)}>취소</button><button className="primary-button" disabled={busy} onClick={() => void remove()}>{busy ? '삭제 중…' : '삭제 확인'}</button></div></dialog>}
  </>;
}
