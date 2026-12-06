import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { api, ApiError, errorMessage } from '../api/client';
import type { Candidate, PlaceSelection, Room, RoomMe } from '../api/client';
import { MAX_IMPORT_SIZE, parsePlaceJson, placeJsonPrompt } from '../api/candidate-import';
import type { ImportPlace } from '../api/candidate-import';

type Registration = Omit<ImportPlace, 'address' | 'isAnonymous'> & {
  selectionToken: string; isAnonymous: boolean; settingsVersion: number; clientRequestId: string;
};
type ImportRow = {
  place: ImportPlace;
  selection?: PlaceSelection;
  recommendationSource?: 'AI' | 'KAKAO';
  reasonSource?: 'AI' | 'KAKAO';
  request?: Registration;
  candidate?: Candidate;
  error?: string;
};

const refreshRequestCodes = new Set(['LOCATION_SELECTION_EXPIRED', 'SETTINGS_CHANGED', 'ANONYMITY_POLICY_CHANGED']);
const stopBatchCodes = new Set(['ROOM_CLOSED', 'SETTINGS_CHANGED', 'SUGGESTION_LIMIT_REACHED']);

function shouldStop(error: unknown) {
  return error instanceof TypeError || (error instanceof ApiError &&
    (error.status >= 500 || [401, 403, 410, 429].includes(error.status) || stopBatchCodes.has(error.code)));
}

async function prepareRegistration(row: ImportRow, room: Room, signal: AbortSignal): Promise<Registration> {
  const { address, isAnonymous: requested, ...fields } = row.place;
  const isAnonymous = requested ?? (room.anonymityPolicy === 'REQUIRED');
  if ((room.anonymityPolicy === 'REQUIRED' && !isAnonymous) || (room.anonymityPolicy === 'DISABLED' && isAnonymous)) {
    throw new Error('JSON의 익명 설정이 이 방의 규칙과 맞지 않아요.');
  }
  let selectionToken = row.selection?.selectionToken;
  if (!selectionToken && row.selection) {
    const { kakaoPlaceId, latitude, longitude } = row.selection;
    const params = new URLSearchParams({
      roomId: room.id, query: fields.placeName, latitude: String(latitude), longitude: String(longitude),
    });
    const { items } = await api<{ items: PlaceSelection[] }>('/places/search?' + params, { signal });
    selectionToken = items.find((item) => item.kakaoPlaceId === kakaoPlaceId)?.selectionToken;
    if (!selectionToken) throw new Error('장소 정보를 다시 확인하지 못했어요. AI 추천을 다시 받아 주세요.');
  }
  if (!selectionToken) {
    const params = new URLSearchParams({ roomId: room.id, query: address, exact: 'true' });
    const resolved = await api<{ items: PlaceSelection[]; isEnd: boolean }>('/addresses/search?' + params, { signal });
    if (!resolved.items.length && resolved.isEnd) throw new Error('일치하는 주소를 찾지 못했어요. 건물번호나 지번을 확인해 주세요.');
    if (resolved.items.length !== 1 || !resolved.isEnd) throw new Error('주소를 하나로 특정할 수 없어요. 지역과 건물번호를 확인해 주세요.');
    selectionToken = resolved.items[0].selectionToken;
  }
  return { ...fields, isAnonymous, selectionToken, settingsVersion: room.version, clientRequestId: crypto.randomUUID() };
}

export function JsonCandidateForm({ room, me, searchAvailable, aiRecommendationLimit, onClose, onRefresh }: {
  room: Room; me: RoomMe; searchAvailable: boolean; onClose: () => void; onRefresh: () => Promise<void>;
  aiRecommendationLimit?: number;
}) {
  const headingId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef<AbortController | null>(null);
  const [value, setValue] = useState('');
  const [fileName, setFileName] = useState('');
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [error, setError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const [copyFallback, setCopyFallback] = useState('');
  const fromAi = aiRecommendationLimit !== undefined;
  const maxRecommendations = Math.min(aiRecommendationLimit ?? 0, me.remainingSuggestions);
  const [count, setCount] = useState(() => String(Math.min(3, maxRecommendations)));
  const [region, setRegion] = useState('');
  const [conditions, setConditions] = useState('');
  const [recommending, setRecommending] = useState(false);
  const [recommendationStatus, setRecommendationStatus] = useState('');
  const recommendationResult = useRef<HTMLParagraphElement>(null);
  const completed = rows.filter((row) => row.candidate && row.candidate.reviewStatus !== 'REJECTED').length;
  const pending = rows.filter((row) => row.candidate?.reviewStatus === 'PENDING').length;
  const remaining = rows.filter((row) => !row.candidate).length;
  const locked = reading || saving || recommending;

  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => { active.current?.abort(); element?.close(); previous?.focus(); };
  }, []);

  useEffect(() => {
    if (recommendationStatus && !recommending) recommendationResult.current?.scrollIntoView({ block: 'nearest' });
  }, [recommendationStatus, recommending]);

  function changeValue(next: string, filename = '') {
    setValue(next);
    setFileName(filename);
    setRows([]);
    setError('');
  }

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setRows([]);
    if (file.size > MAX_IMPORT_SIZE) { setError('JSON 파일 크기는 1MB 이하여야 해요.'); return; }
    setReading(true);
    try { changeValue(await file.text(), file.name); }
    catch { setError('파일을 읽지 못했어요. JSON 내용을 붙여넣어 주세요.'); }
    finally { setReading(false); }
  }

  async function copyPrompt() {
    const text = placeJsonPrompt(me.remainingSuggestions);
    setCopyFallback('');
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('AI 프롬프트를 복사했어요.');
    } catch {
      setCopyStatus('아래 내용을 선택해 직접 복사해 주세요.');
      setCopyFallback(text);
    }
  }

  function preview() {
    try {
      const places = parsePlaceJson(value);
      if (places.length > me.remainingSuggestions) {
        throw new Error(`현재 ${me.remainingSuggestions}개까지 등록할 수 있어요. JSON의 장소 수를 줄여 주세요.`);
      }
      setRows(places.map((place) => ({ place })));
      setError('');
    } catch (cause) { setRows([]); setError(errorMessage(cause)); }
  }

  async function recommend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requested = Number(count);
    if (locked || !searchAvailable || !me.canContribute || !region.trim() || !conditions.trim()
      || !Number.isInteger(requested) || requested < 1 || requested > maxRecommendations) return;
    const controller = new AbortController();
    active.current = controller;
    setRecommending(true);
    setError('');
    setRecommendationStatus('');
    setRows([]);
    try {
      const { recommendations } = await api<{
        recommendations: {
          selection: PlaceSelection; recommendationReason: string; source?: 'AI' | 'KAKAO'; reasonSource?: 'AI' | 'KAKAO';
        }[];
      }>(
        '/rooms/' + room.id + '/ai-recommendations',
        { method: 'POST', body: { count: requested, region: region.trim(), conditions: conditions.trim() }, signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      setRows(recommendations.map(({ selection, recommendationReason, source, reasonSource }) => ({
        selection,
        recommendationSource: source,
        reasonSource,
        place: { address: selection.address, placeName: selection.placeName ?? '', addressDetail: '', recommendationReason },
      })));
      if (!recommendations.length) {
        setRecommendationStatus('새 후보를 찾지 못했어요. 지역에 역이나 건물 이름을 넣고 다시 찾아보세요.');
      } else {
        setRecommendationStatus('후보 ' + recommendations.length + '개를 찾았어요. 아래에서 확인하고 등록해 주세요.');
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      if (!controller.signal.aborted) setRecommending(false);
    }
  }

  async function register() {
    if (locked || !searchAvailable || !me.canContribute || !remaining) return;
    const controller = new AbortController();
    active.current = controller;
    setSaving(true);
    setError('');
    const batch = [...rows];
    try {
      for (const [index, item] of batch.entries()) {
        if (item.candidate || controller.signal.aborted) continue;
        const row: ImportRow = { ...item, error: undefined };
        let stop = false;
        try {
          row.request ??= await prepareRegistration(row, room, controller.signal);
          const result = await api<{ candidate: Candidate }>(`/rooms/${room.id}/candidates`, {
            method: 'POST', body: row.request, signal: controller.signal,
          });
          if (result.candidate.deleted) {
            row.request = undefined;
            throw new Error('이 요청의 후보는 이미 삭제됐어요. 필요한 경우 다시 등록해 주세요.');
          }
          row.candidate = result.candidate;
        } catch (cause) {
          if (controller.signal.aborted) return;
          row.error = errorMessage(cause);
          if (cause instanceof ApiError && refreshRequestCodes.has(cause.code)) {
            row.request = undefined;
            if (cause.code === 'LOCATION_SELECTION_EXPIRED' && row.selection) {
              row.selection = { ...row.selection, selectionToken: '' };
            }
          }
          stop = shouldStop(cause);
        }
        batch[index] = row;
        setRows([...batch]);
        if (stop) break;
      }
      if (!controller.signal.aborted) await onRefresh().catch(() => {});
    } finally {
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return <dialog ref={dialog} className="place-dialog json-place-dialog" aria-labelledby={headingId}
    onCancel={(event) => { if (reading || saving) event.preventDefault(); else onClose(); }}>
    <header className="dialog-heading">
      <h2 id={headingId}>{fromAi ? 'AI로 장소 추천받기' : 'JSON으로 장소 등록'}</h2>
      <p>현재 {me.currentCandidateCount}개 등록 · {me.remainingSuggestions}개 더 등록할 수 있어요.</p>
      <button type="button" className="info-close" aria-label={fromAi ? 'AI 추천 창 닫기' : 'JSON 등록 창 닫기'} disabled={reading || saving} onClick={onClose}>×</button>
    </header>
    {fromAi ? <form className="stack-form json-import-fields" onSubmit={(event) => void recommend(event)} aria-busy={recommending}>
      <div className="field-row">
        <label>추천 개수
          <input type="number" min={1} max={Math.max(1, maxRecommendations)} value={count} required
            onChange={(event) => setCount(event.target.value)} disabled={locked || maxRecommendations < 1} />
        </label>
        <label>지역 또는 장소
          <input value={region} maxLength={100} placeholder="수원 아주대 정문 근처" required
            onChange={(event) => setRegion(event.target.value)} disabled={locked} />
        </label>
      </div>
      <label>모임 조건
        <textarea rows={3} maxLength={500} value={conditions} placeholder="6명, 1인당 2만 원 이내, 대화하기 조용한 식당" required
          onChange={(event) => setConditions(event.target.value)} disabled={locked} />
      </label>
      <p className="hint">입력 내용은 Gemini로 전송돼요. 추천 결과를 확인한 뒤 원하는 후보를 등록할 수 있어요.</p>
      <button type="submit" className="primary-button" disabled={locked || !searchAvailable || maxRecommendations < 1 || !region.trim() || !conditions.trim()}>
        {recommending ? '장소를 찾는 중…' : '추천받기'}
      </button>
    </form> : <>
    <div className="json-copy-actions">
      <button type="button" className="secondary-button" disabled={saving} onClick={() => void copyPrompt()}>AI 프롬프트 복사</button>
    </div>
    {copyStatus && <p className="hint" role="status">{copyStatus}</p>}
    {copyFallback && <textarea className="json-input" aria-label="직접 복사할 내용" readOnly value={copyFallback} onFocus={(event) => event.currentTarget.select()} />}
    {!searchAvailable && <p className="hint" role="status">주소 검색이 준비되면 장소를 등록할 수 있어요.</p>}
    <div className="stack-form json-import-fields">
      <label>JSON 붙여넣기
        <textarea className="json-input" rows={5} value={value} onChange={(event) => changeValue(event.target.value)} maxLength={MAX_IMPORT_SIZE} spellCheck={false} disabled={locked} placeholder='[{"address":"서울 중구 세종대로 110"}]' />
      </label>
      <label>또는 JSON 파일 선택
        <input type="file" accept=".json,application/json" disabled={locked} onChange={(event) => void openFile(event)} />
        {fileName && <span className="hint">{fileName}</span>}
      </label>
      <button type="button" className="secondary-button" disabled={locked || !value.trim() || rows.length > 0} onClick={preview}>장소 미리보기</button>
    </div>
    </>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {recommending && <p className="hint" role="status">카카오맵에서 등록할 수 있는 후보를 찾고 있어요.</p>}
    {recommendationStatus && <p ref={recommendationResult} className="hint" role="status">{recommendationStatus}</p>}
    {rows.length > 0 && <section className="json-preview" aria-label="등록할 장소">
      <h3>장소 {rows.length}개</h3>
      <ol>{rows.map((row, index) => <li key={row.selection?.kakaoPlaceId ?? index}>
        <strong>{row.place.placeName || row.candidate?.address || row.place.address}</strong>
        {row.place.placeName && <span>{row.candidate?.address ?? row.place.address}</span>}
        {row.place.addressDetail && <span>{row.place.addressDetail}</span>}
        {row.recommendationSource === 'KAKAO' && <span className="hint">카카오맵 주변 검색 결과</span>}
        {row.place.recommendationReason && (fromAi ? <div className="ai-candidate-reason">
          <strong>{row.reasonSource === 'KAKAO' ? '카카오맵 장소 정보' : 'AI 추천 이유'}</strong>
          <p>{row.place.recommendationReason}</p>
        </div> : <span>{row.place.recommendationReason}</span>)}
        {row.error && <span className="form-error">{row.error}</span>}
        {row.candidate && <span className="json-result">{row.candidate.reviewStatus === 'PENDING' ? '승인 대기' : row.candidate.reviewStatus === 'REJECTED' ? '반려' : '등록 완료'}</span>}
        {fromAi && !row.candidate && <button type="button" className="text-button" disabled={locked}
          aria-label={(row.place.placeName || row.place.address) + ' 제외'} onClick={() => setRows((current) => current.filter((item) => item !== row))}>제외</button>}
      </li>)}</ol>
      <p className="hint" role="status">{saving ? '주소를 확인하고 등록하고 있어요…' : rows.some((row) => row.error || row.candidate) ? `접수 ${completed}개${pending ? ` · 승인 대기 ${pending}개` : ''} · 미등록 ${rows.length - completed}개` : '주소를 확인한 뒤 등록해 주세요.'}</p>
      {remaining > 0 && <button type="button" className="primary-button full-button" disabled={locked || !searchAvailable || !me.canContribute} onClick={() => void register()}>
        {saving ? '등록 중…' : rows.some((row) => row.error || row.candidate) ? `남은 ${remaining}개 다시 등록` : `${remaining}개 등록하기`}
      </button>}
    </section>}
  </dialog>;
}
