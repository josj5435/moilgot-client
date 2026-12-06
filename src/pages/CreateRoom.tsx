import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage, isSocialAuth } from '../api/client';
import type { Room, RoomSettings } from '../api/client';
import { useAuth } from '../auth';
import { Layout } from '../components/Layout';
import { EntryHeading } from '../components/EntryHeading';
import { LegacyIdentities } from '../components/LegacyIdentities';
import { RoomFields } from '../components/RoomFields';
import { SocialLogin } from '../components/SocialLogin';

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
  const { user, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [draft] = useState(readDraft);
  const [values, setValues] = useState<RoomSettings>(() => draft?.values ?? {
    title: '', reason: '', anonymityPolicy: 'OPTIONAL', participantAuthLevel: 'LENIENT',
    voteVisibility: 'PRIVATE', suggestionLimit: 10, resultEmail: '', expiresAt: '',
  });
  const [defaultDeadline] = useState(() => new Date(Date.now() + 3 * 86400000).toISOString());
  const [nickname, setNickname] = useState(draft?.nickname ?? '');
  const [candidateReviewRequired, setCandidateReviewRequired] = useState(draft?.candidateReviewRequired ?? false);
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const usesLoginId = values.participantAuthLevel === 'LENIENT';
  const requiresSocialLogin = !usesLoginId && !isSocialAuth(user?.authMethod);

  useEffect(() => { try { sessionStorage.removeItem(draftKey); } catch { /* Draft storage is optional. */ } }, []);
  function saveDraft() {
    sessionStorage.setItem(draftKey, JSON.stringify({ values, nickname, candidateReviewRequired, startedAt: Date.now() }));
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || requiresSocialLogin) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<{ room: Room }>('/rooms', {
        method: 'POST',
        body: {
          ...values,
          expiresAt: values.expiresAt || undefined,
          nickname,
          candidateReviewRequired,
          ...(usesLoginId ? { username } : {}),
        },
      });
      await refresh();
      navigate(`/rooms/${result.room.id}`);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <Layout>
    <div className="entry-flow">
      {!loading && user?.authMethod === 'GUEST_LEGACY' ? <LegacyIdentities /> : <section className="form-card entry-card">
        <EntryHeading><h1>모임방 만들기</h1></EntryHeading>
        {loading ? <div className="entry-content"><p role="status">참여 정보를 확인하고 있어요…</p></div> :
          <form className="entry-content create-room-form" onSubmit={submit}>
            <RoomFields values={values} onChange={setValues} creation={{
              defaultDeadline,
              identities: <div className="field-row create-room-identity">
                <label>닉네임
                  <input value={nickname} onChange={(event) => setNickname(event.target.value)} minLength={2} maxLength={20} required placeholder="2~20자" />
                  <span className="hint">이름은 나중에 바꿀 수 없어요.</span>
                </label>
                {usesLoginId && <label>재입장용 아이디
                  <input value={username} onChange={(event) => setUsername(event.target.value)} pattern="[a-zA-Z0-9_]{4,30}" minLength={4} maxLength={30} required autoComplete="username" placeholder="영문·숫자·밑줄 4~30자" />
                  <span className="hint">초대 코드와 함께 다시 입장할 때 써요.</span>
                </label>}
              </div>,
              candidateReview: <label>추천 장소 공개<select value={candidateReviewRequired ? 'REVIEW' : 'IMMEDIATE'} onChange={(event) => setCandidateReviewRequired(event.target.value === 'REVIEW')}>
                <option value="IMMEDIATE">등록 즉시 공개</option><option value="REVIEW">개최자 승인 후 공개</option>
              </select><span className="hint">승인 후 공개를 선택하면 승인된 장소만 투표할 수 있어요. 이 방식은 개설 후 바꿀 수 없어요.</span></label>,
            }} />
            {requiresSocialLogin && <div className="notice"><p>엄격 방을 만들려면 소셜 로그인이 필요해요.</p><SocialLogin beforeRedirect={saveDraft} /></div>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="primary-button full-button" disabled={busy || requiresSocialLogin}>{busy ? '만드는 중…' : '방 만들기'} <span aria-hidden="true">↗</span></button>
          </form>}
      </section>}
    </div>
  </Layout>;
}
