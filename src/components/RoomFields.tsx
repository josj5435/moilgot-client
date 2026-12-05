import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { RoomSettings } from '../api/client';
export const AUTH_DESCRIPTIONS = {
  LENIENT: '비밀번호 없이 방별 아이디와 최초 닉네임으로 참여합니다. 같은 코드+아이디로 다른 기기에서도 복원하지만 아이디를 아는 사람도 같은 기록에 접근할 수 있습니다. 아이디는 마감 후 7일에 삭제됩니다.',
  STRICT: '구글 로그인 후 닉네임을 설정합니다. 같은 구글 계정의 재입장을 구별하지만 여러 계정을 가진 사람까지 완전히 막지는 못합니다.',
};
export const anonymityLabel: Record<string, string> = { REQUIRED: '의무', OPTIONAL: '선택', DISABLED: '불가능' };
export function toLocalInput(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
const minutes = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));
function deadlineParts(iso: string) {
  const local = toLocalInput(iso);
  return { date: local.slice(0, 10), hour: local.slice(11, 13), minute: local.slice(14, 16) };
}
function DeadlineField({ value, min, max, onChange }: { value: string; min: string; max: string; onChange: (value: string) => void }) {
  const [parts, setParts] = useState(() => deadlineParts(value));
  const dateInput = useRef<HTMLInputElement>(null);
  const hintId = useId();
  useEffect(() => { setParts(deadlineParts(value)); }, [value]);
  const local = `${parts.date}T${parts.hour}:${parts.minute}`;
  const error = parts.date && local < min ? '마감 시각은 현재보다 미래로 설정해 주세요.'
    : parts.date && local > max ? '마감 시각은 최초 생성 후 7일 이내로 설정해 주세요.' : '';
  useEffect(() => { dateInput.current?.setCustomValidity(error); }, [error]);
  function update(part: keyof typeof parts, value: string) {
    const next = { ...parts, [part]: value };
    setParts(next);
    if (next.date) {
      const date = new Date(`${next.date}T${next.hour}:${next.minute}`);
      if (!Number.isNaN(date.getTime())) onChange(date.toISOString());
    }
  }
  return <fieldset className="deadline-field" aria-describedby={hintId}>
    <legend>마감 시각 <span className="required-mark">필수</span></legend>
    <div className="deadline-inputs">
      <label className="deadline-date">날짜<input ref={dateInput} type="date" aria-label="마감 날짜" value={parts.date} min={min.slice(0, 10)} max={max.slice(0, 10)} required aria-invalid={Boolean(error)} onInput={(event) => update('date', event.currentTarget.value)} /></label>
      <label>시 (00~23)<select aria-label="마감 시간 (24시간제)" value={parts.hour} onChange={(event) => update('hour', event.target.value)}>{hours.map((hour) => <option key={hour} value={hour}>{hour}</option>)}</select></label>
      <label>분<select aria-label="마감 분" value={parts.minute} onChange={(event) => update('minute', event.target.value)}>{minutes.map((minute) => <option key={minute} value={minute}>{minute}</option>)}</select></label>
    </div>
    {error && <p className="form-error" role="status">{error}</p>}
    <p className="hint" id={hintId}>기본 3일, 최초 생성 후 최대 7일. 시간은 24시간제이며 현재 기기의 시간대를 사용합니다.</p>
  </fieldset>;
}
export const formatDate = (iso: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) + ' (KST)';
type RoomFieldsProps = {
  values: RoomSettings;
  onChange: (value: RoomSettings) => void;
  createdAt?: string;
  creation?: { identities: ReactNode; candidateReview: ReactNode; defaultDeadline: string };
};

const shortDeadline = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function RoomFields({ values, onChange, createdAt, creation }: RoomFieldsProps) {
  function update<K extends keyof RoomSettings>(key: K, value: RoomSettings[K]) { onChange({ ...values, [key]: value }); }
  const title = <label>
    <span>모임방 이름{!creation && <> <span className="required-mark">필수</span></>}</span>
    <input value={values.title} onChange={(event) => update('title', event.target.value)} maxLength={80} required placeholder="예: 주말 독서 모임" />
  </label>;
  const deadline = <DeadlineField
    value={creation && !values.expiresAt ? creation.defaultDeadline : values.expiresAt}
    min={toLocalInput(new Date().toISOString())}
    max={toLocalInput(new Date(new Date(createdAt ?? Date.now()).getTime() + 7 * 86400000).toISOString())}
    onChange={(value) => update('expiresAt', value)}
  />;
  const email = <label>
    <span>결과 수신 이메일{!creation && <> <span className="required-mark">필수</span></>}</span>
    <input type="email" value={values.resultEmail} onChange={(event) => update('resultEmail', event.target.value)} maxLength={254} required placeholder="name@example.com" autoComplete="email" />
    {!creation && <span className="hint">입력한 주소로 결과가 발송됩니다. 주소를 다시 확인해 주세요. 잘못 입력해도 마감 후 7일 동안 생성자 로그인으로 결과를 볼 수 있습니다.</span>}
  </label>;
  const anonymityAndLimit = <div className="field-row">
    <label>추천인 익명화
      <select value={values.anonymityPolicy} onChange={(event) => update('anonymityPolicy', event.target.value as RoomSettings['anonymityPolicy'])}>
        <option value="REQUIRED">의무</option><option value="OPTIONAL">선택</option><option value="DISABLED">불가능</option>
      </select>
    </label>
    <label>1인당 장소 제한
      <input type="number" min={1} max={100} required value={Number.isFinite(values.suggestionLimit) ? values.suggestionLimit : ''} onChange={(event) => update('suggestionLimit', event.target.value === '' ? NaN : Number(event.target.value))} />
    </label>
  </div>;
  const visibility = <label>투표자 공개
    <select value={values.voteVisibility} onChange={(event) => update('voteVisibility', event.target.value as RoomSettings['voteVisibility'])}>
      <option value="PRIVATE">비공개</option><option value="PUBLIC">공개</option>
    </select>
    <span className="hint">{creation ? '공개하면 화면과 결과 파일에 투표자 닉네임이 표시돼요.' : '공개하면 기존 투표를 포함한 추천·비추천 투표자의 닉네임을 화면과 결과 Excel에서 볼 수 있습니다. 비공개여도 투표 수는 표시합니다. 추천인 익명 설정과는 별개입니다.'}</span>
  </label>;
  const reason = <label>모임을 여는 이유
    <textarea rows={3} value={values.reason} onChange={(event) => update('reason', event.target.value)} maxLength={1000} placeholder="어떤 만남을 준비하고 있나요?" />
    <span className="hint">{creation ? '선택 · 참여자에게 공개' : '참여자에게 공개됩니다. 최대 1,000자.'}</span>
  </label>;

  if (creation) {
    const strict = values.participantAuthLevel === 'STRICT';
    const deadlineText = values.expiresAt ? shortDeadline.format(new Date(values.expiresAt)) : '개설 후 3일';
    return <div className="stack-form room-fields">
      {title}
      {creation.identities}
      {email}
      <details className="create-room-options" onInvalidCapture={(event) => { event.currentTarget.open = true; }}>
        <summary><strong>세부 설정</strong><span>마감 {deadlineText} · {strict ? '구글 참여' : '아이디 참여'}</span></summary>
        <div className="stack-form create-room-option-fields">
          {deadline}
          <label>참여 방식<select value={values.participantAuthLevel} onChange={(event) => update('participantAuthLevel', event.target.value as RoomSettings['participantAuthLevel'])}>
            <option value="LENIENT">아이디로 참여</option><option value="STRICT">구글 로그인으로 참여</option>
          </select><span className="hint">{strict ? '개최자와 참여자 모두 구글 로그인이 필요해요.' : '비밀번호 없이 아이디로 참여해요. 아이디를 아는 사람도 같은 권한으로 접근할 수 있어요.'}</span></label>
          {creation.candidateReview}
          {anonymityAndLimit}
          {visibility}
          {reason}
        </div>
      </details>
    </div>;
  }

  return <div className="stack-form room-fields">
    {title}
    <fieldset><legend>참여자 인증 수준</legend><div className="choice-grid">{(['LENIENT', 'STRICT'] as const).map((level) => <label key={level} className={`choice ${values.participantAuthLevel === level ? 'selected' : ''}`}><input type="radio" name="authLevel" value={level} checked={values.participantAuthLevel === level} onChange={() => update('participantAuthLevel', level)} /><strong>{level === 'LENIENT' ? '관대 · 편하게 참여' : '엄격 · 구글 인증'}</strong><span>{AUTH_DESCRIPTIONS[level]}</span></label>)}</div></fieldset>
    {anonymityAndLimit}
    <p className="hint">현재 등록된 장소 수로 제한합니다. 삭제하면 다시 등록할 수 있으며, 제한을 낮춰도 기존 장소는 유지됩니다.</p>
    {visibility}
    {deadline}
    {email}
    {reason}
  </div>;
}
