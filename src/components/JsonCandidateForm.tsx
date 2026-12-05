import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { api, ApiError, errorMessage } from '../api/client';
import type { Candidate, PlaceSelection, Room, RoomMe } from '../api/client';
import { MAX_IMPORT_SIZE, parsePlaceJson, placeJsonExample, placeJsonPrompt } from '../api/candidate-import';
import type { ImportPlace } from '../api/candidate-import';

type Registration = Omit<ImportPlace, 'address' | 'isAnonymous'> & {
  selectionToken: string; isAnonymous: boolean; settingsVersion: number; clientRequestId: string;
};
type ImportRow = {
  place: ImportPlace;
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

async function prepareRegistration(place: ImportPlace, room: Room, signal: AbortSignal): Promise<Registration> {
  const { address, isAnonymous: requested, ...fields } = place;
  const isAnonymous = requested ?? (room.anonymityPolicy === 'REQUIRED');
  if ((room.anonymityPolicy === 'REQUIRED' && !isAnonymous) || (room.anonymityPolicy === 'DISABLED' && isAnonymous)) {
    throw new Error('JSON의 익명 설정이 이 방의 규칙과 맞지 않아요.');
  }
  const params = new URLSearchParams({ roomId: room.id, query: address, exact: 'true' });
  const resolved = await api<{ items: PlaceSelection[]; isEnd: boolean }>(`/addresses/search?${params}`, { signal });
  if (!resolved.items.length && resolved.isEnd) throw new Error('일치하는 주소를 찾지 못했어요. 건물번호나 지번을 확인해 주세요.');
  if (resolved.items.length !== 1 || !resolved.isEnd) throw new Error('주소를 하나로 특정할 수 없어요. 지역과 건물번호를 확인해 주세요.');
  return { ...fields, isAnonymous, selectionToken: resolved.items[0].selectionToken, settingsVersion: room.version, clientRequestId: crypto.randomUUID() };
}

export function JsonCandidateForm({ room, me, searchAvailable, onClose, onRefresh }: {
  room: Room; me: RoomMe; searchAvailable: boolean; onClose: () => void; onRefresh: () => Promise<void>;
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
  const completed = rows.filter((row) => row.candidate && row.candidate.reviewStatus !== 'REJECTED').length;
  const pending = rows.filter((row) => row.candidate?.reviewStatus === 'PENDING').length;
  const remaining = rows.filter((row) => !row.candidate).length;
  const locked = reading || saving;

  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => { active.current?.abort(); element?.close(); previous?.focus(); };
  }, []);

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

  async function copy(text: string, label: string) {
    setCopyFallback('');
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus(`${label} 복사 완료`);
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

  async function register() {
    if (saving || !searchAvailable || !me.canContribute || !remaining) return;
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
          row.request ??= await prepareRegistration(row.place, room, controller.signal);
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
          if (cause instanceof ApiError && refreshRequestCodes.has(cause.code)) row.request = undefined;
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
    onCancel={(event) => { if (locked) event.preventDefault(); else onClose(); }}>
    <header className="dialog-heading">
      <h2 id={headingId}>JSON으로 장소 등록</h2>
      <p>현재 {me.currentCandidateCount}개 등록 · {me.remainingSuggestions}개 더 등록할 수 있어요.</p>
      <button type="button" className="info-close" aria-label="JSON 등록 창 닫기" disabled={locked} onClick={onClose}>×</button>
    </header>
    <div className="json-copy-actions">
      <button type="button" className="secondary-button" onClick={() => void copy(placeJsonExample, 'JSON 형식')}>JSON 형식 복사</button>
      <button type="button" className="secondary-button" onClick={() => void copy(placeJsonPrompt(me.remainingSuggestions), '프롬프트')}>AI 프롬프트 복사</button>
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
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="button" className="secondary-button" disabled={locked || !value.trim() || rows.length > 0} onClick={preview}>장소 미리보기</button>
    </div>
    {rows.length > 0 && <section className="json-preview" aria-label="등록할 장소">
      <h3>장소 {rows.length}개</h3>
      <ol>{rows.map((row, index) => <li key={index}>
        <strong>{row.place.placeName || row.candidate?.address || row.place.address}</strong>
        {row.place.placeName && <span>{row.candidate?.address ?? row.place.address}</span>}
        {row.place.addressDetail && <span>{row.place.addressDetail}</span>}
        {row.place.recommendationReason && <span>{row.place.recommendationReason}</span>}
        {row.error && <span className="form-error">{row.error}</span>}
        {row.candidate && <span className="json-result">{row.candidate.reviewStatus === 'PENDING' ? '승인 대기' : row.candidate.reviewStatus === 'REJECTED' ? '반려' : '등록 완료'}</span>}
      </li>)}</ol>
      <p className="hint" role="status">{saving ? '주소를 확인하고 등록하고 있어요…' : rows.some((row) => row.error || row.candidate) ? `접수 ${completed}개${pending ? ` · 승인 대기 ${pending}개` : ''} · 미등록 ${rows.length - completed}개` : '주소를 확인한 뒤 등록해 주세요.'}</p>
      {remaining > 0 && <button type="button" className="primary-button full-button" disabled={locked || !searchAvailable || !me.canContribute} onClick={() => void register()}>
        {saving ? '등록 중…' : rows.some((row) => row.error || row.candidate) ? `남은 ${remaining}개 다시 등록` : `${remaining}개 등록하기`}
      </button>}
    </section>}
  </dialog>;
}
