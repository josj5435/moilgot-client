import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import type { Room, RoomSettings } from '../api/client';
import { useAuth } from '../auth';
import { Layout } from '../components/Layout';
import { LegacyIdentities } from '../components/LegacyIdentities';
import { RoomFields } from '../components/RoomFields';
import { GoogleButton } from '../components/GoogleButton';

const draftKey = 'moilgot-create-room-draft';
function readDraft() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null') as {
      values: RoomSettings; nickname: string; candidateReviewRequired: boolean; startedAt: number;
    } | null;
    return draft && Date.now() - draft.startedAt < 10 * 60_000 ? draft : null;
  } catch { return null; }
}

export function CreateRoom() {
  const { user, loading,refresh } = useAuth();
  const navigate = useNavigate();
  const [draft] = useState(readDraft);
  const [values, setValues] = useState<RoomSettings>(() => draft?.values ?? ({ title: '', reason: '', anonymityPolicy: 'OPTIONAL', participantAuthLevel: 'LENIENT', voteVisibility: 'PRIVATE', suggestionLimit: 10, resultEmail: '', expiresAt: new Date(Date.now() + 3 * 86400000).toISOString() }));
  const [nickname, setNickname] = useState(draft?.nickname ?? '');
  const [candidateReviewRequired, setCandidateReviewRequired] = useState(draft?.candidateReviewRequired ?? false);
  const [username,setUsername]=useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { try { sessionStorage.removeItem(draftKey); } catch { /* Draft storage is optional. */ } }, []);
  function saveDraft() {
    sessionStorage.setItem(draftKey, JSON.stringify({ values, nickname, candidateReviewRequired, startedAt: Date.now() }));
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try { const result = await api<{ room: Room }>('/rooms', { method: 'POST', body: { ...values, nickname, candidateReviewRequired, ...(values.participantAuthLevel==='LENIENT'?{username}:{}) } }); await refresh();navigate(`/rooms/${result.room.id}`); }
    catch (error) { setError(errorMessage(error)); } finally { setBusy(false); }
  }
  return <Layout><div className="flow-heading"><p className="eyebrow">OUR NEXT MEETUP</p><h1>우리 모임을 시작해요</h1><p>장소를 함께 고를 사람들을 초대해 보세요.</p></div>
    {loading ? <p role="status">참여 정보를 확인하고 있어요…</p> : user?.authMethod==='GUEST_LEGACY'?<LegacyIdentities/>:<>
      <form className="form-card" onSubmit={submit}>
        <RoomFields values={values} onChange={setValues} />
        <div className="stack-form"><label>추천 장소 공개 방식<select value={candidateReviewRequired ? 'REVIEW' : 'IMMEDIATE'} onChange={(event) => setCandidateReviewRequired(event.target.value === 'REVIEW')}>
          <option value="IMMEDIATE">등록 즉시 공개</option><option value="REVIEW">개최자 승인 후 공개</option>
        </select><span className="hint">승인 후 공개를 선택하면 개최자가 허용한 후보만 지도에 표시되고 투표할 수 있어요. 이 설정은 방을 만들 때 정합니다.</span></label></div>
        {values.participantAuthLevel==='LENIENT'&&<label className="nickname-field">이 방의 생성자 아이디<input value={username} onChange={e=>setUsername(e.target.value)} pattern="[a-zA-Z0-9_]{4,30}" minLength={4} maxLength={30} required autoComplete="username" placeholder="영문·숫자·밑줄 4~30자"/><span className="hint">비밀번호가 없으며 초대 코드+아이디로 관리 권한을 복원합니다. 아이디를 아는 사람이 같은 권한에 접근할 수 있어요.</span></label>}
        <label className="nickname-field">이 방에서 사용할 닉네임 <span className="required-mark">필수</span><input value={nickname} onChange={(event) => setNickname(event.target.value)} minLength={2} maxLength={20} required placeholder="2~20자" /><span className="hint">최초 설정 후 변경할 수 없으며, 공개 추천인 이름으로 사용됩니다.</span></label>
        {values.participantAuthLevel === 'STRICT' && user?.authMethod !== 'GOOGLE' && <div className="notice"><p>엄격 방은 생성자도 구글 인증이 필요합니다.</p><GoogleButton beforeRedirect={saveDraft} /></div>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button full-button" disabled={busy || (values.participantAuthLevel === 'STRICT' && user?.authMethod !== 'GOOGLE')}>{busy ? '모임방 만드는 중…' : '모임방 만들고 초대하기'} <span aria-hidden="true">↗</span></button>
      </form>
    </>}
  </Layout>;
}
