import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import type { Room, RoomSettings } from '../api/client';
import { useAuth } from '../auth';
import { Layout } from '../components/Layout';
import { RoomFields } from '../components/RoomFields';

type FullSettings = Room & { resultEmail: string };
export function RoomSettingsPage() {
  const { roomId } = useParams();
  const { user, loading } = useAuth();
  const [original, setOriginal] = useState<FullSettings | null>(null);
  const [values, setValues] = useState<RoomSettings | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (loading || !roomId) return;
    const controller = new AbortController(); setOriginal(null); setValues(null); setError('');
    api<{ settings: FullSettings }>(`/rooms/${roomId}/settings`, { signal: controller.signal })
      .then(({ settings }) => { if (!controller.signal.aborted) { setOriginal(settings); setValues({ title: settings.title, reason: settings.reason ?? '', anonymityPolicy: settings.anonymityPolicy, participantAuthLevel: settings.participantAuthLevel, voteVisibility: settings.voteVisibility, suggestionLimit: settings.suggestionLimit, resultEmail: settings.resultEmail, expiresAt: settings.expiresAt }); } })
      .catch((error: unknown) => { if (!controller.signal.aborted) setError(errorMessage(error)); });
    return () => controller.abort();
  }, [roomId, loading, user?.id, user?.authMethod, user?.roomId, retry]);
  async function save(event: FormEvent) {
    event.preventDefault(); if (!original || !values) return;
    if (!reviewing) { setReviewing(true); setSaved(false); return; }
    setBusy(true); setError('');
    try {
      const result = await api<{ settings: FullSettings }>(`/rooms/${roomId}/settings`, { method: 'PATCH', body: { ...values, version: original.version } });
      setOriginal(result.settings); setSaved(true); setReviewing(false);
    } catch (error) { setError(errorMessage(error)); } finally { setBusy(false); }
  }
  return <Layout><div className="flow-heading"><p className="eyebrow">ROOM SETTINGS</p><h1>우리 모임의 설정</h1><p>진행 중인 모임은 생성자가 설정을 바꿀 수 있어요.</p><Link to={`/rooms/${roomId}`}>← 모임방으로 돌아가기</Link></div>
    {!values || !original ? error ? <div className="notice"><p className="form-error" role="alert">{error}</p><button onClick={() => setRetry((value) => value + 1)}>다시 불러오기</button></div> : <p role="status">생성자 권한을 확인하고 있어요…</p> : original.status === 'CLOSED' ? <div className="notice">마감된 방의 설정은 변경할 수 없습니다.</div> : <form className="form-card" onSubmit={save}>
      <RoomFields values={values} createdAt={original.createdAt} onChange={(value) => { setValues(value); setReviewing(false); setSaved(false); }} />
      <p className="hint">추천 장소 공개 방식 · {original.candidateReviewRequired ? '개최자 승인 후 공개' : '등록 즉시 공개'}</p>
      {reviewing && values.voteVisibility !== original.voteVisibility && <div className="notice"><strong>투표자 공개 설정 변경</strong><p>{values.voteVisibility === 'PUBLIC' ? '이미 진행된 투표를 포함해 추천·비추천 투표자의 닉네임을 참여자에게 공개하며 결과 Excel에도 포함합니다.' : '추천·비추천 수는 계속 표시하고 투표자 닉네임은 화면과 결과 Excel에서 숨깁니다.'}</p></div>}
      {reviewing && <div className="notice review-notice"><strong>변경 내용을 확인해 주세요</strong><p>이미 등록된 장소·투표·닉네임은 유지됩니다. 새 제한과 익명 정책은 이후 등록에 적용되며, 기존 익명 장소는 계속 익명으로 표시됩니다.</p>{values.participantAuthLevel !== original.participantAuthLevel && <p>{values.participantAuthLevel === 'STRICT' ? '엄격으로 바꾸면 이후 입장·등록·삭제·투표에 구글 인증이 필요합니다. 먼저 구글 계정을 연결하면 기존 기록으로 참여할 수 있습니다.' : '관대로 바꾸면 기존 구글 참여 기록을 유지하면서 초대 코드와 방별 아이디로 참여할 수 있습니다.'}</p>}</div>}
      {error && <div role="alert"><p className="form-error">{error}</p><button type="button" className="text-button" onClick={() => { setReviewing(false); setRetry((value) => value + 1); }}>최신 설정 다시 불러오기</button></div>}
      {saved && <p className="success-message" role="status">설정을 저장했어요.</p>}
      <button className="primary-button full-button" disabled={busy}>{busy ? '저장 중…' : reviewing ? '확인한 설정 저장하기' : '변경 내용 확인하기'}</button>
    </form>}
  </Layout>;
}
