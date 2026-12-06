export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}
type Csrf = { token: string; googleNonce: string };
let pendingCsrf: Promise<Csrf> | null = null;
export async function api<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal; authProof?: { token: string; csrf: string } } = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.authProof) headers.Authorization = `Bearer ${options.authProof.token}`;
  if (method !== 'GET') {
    headers['X-CSRF-Token'] = options.authProof?.csrf ?? (await getCsrf()).token;
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(`/api${path}`, { method, headers, credentials: 'same-origin',
    body: options.body === undefined ? undefined : JSON.stringify(options.body), signal: options.signal });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(data?.code ?? 'REQUEST_FAILED', data?.message ?? '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.', response.status);
  return data as T;
}
export function getCsrf(): Promise<Csrf> {
  if (!pendingCsrf) pendingCsrf = api<Csrf>('/auth/csrf').finally(() => { pendingCsrf = null; });
  return pendingCsrf;
}
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : '연결을 확인하고 다시 시도해 주세요.';
export async function downloadReport(roomId: string) {
  const response = await fetch(`/api/rooms/${roomId}/results.xlsx`, { credentials: 'same-origin' });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(data?.code ?? 'REQUEST_FAILED', data?.message ?? '결과 파일을 내려받지 못했어요.', response.status);
  }
  const filename = response.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/i)?.[1] ?? 'meeting-result.xlsx';
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export type ResultDelivery = { status: 'NOT_READY' | 'PENDING' | 'PROCESSING' | 'RETRY_WAIT' | 'SENT' | 'FAILED' | 'EXPIRED';
  configured: boolean; canRetry: boolean; recipient?: string; attemptCount?: number;
  nextAttemptAt?: string | null; sentAt?: string | null; errorMessage?: string | null };
export type User = { id: string; authMethod: 'GUEST_LEGACY' | 'LOGIN_ID' | 'GOOGLE' | 'NAVER'; username: string | null; hasGoogle: boolean; hasNaver?: boolean; roomId: string | null };
export const isSocialAuth = (method: User['authMethod'] | undefined) => method === 'GOOGLE' || method === 'NAVER';
export type SupabaseAuthConfig = { url: string; publishableKey: string };
export type RoomSettings = {
  title: string; reason: string; anonymityPolicy: 'REQUIRED' | 'OPTIONAL' | 'DISABLED';
  participantAuthLevel: 'LENIENT' | 'STRICT'; voteVisibility: 'PUBLIC' | 'PRIVATE'; suggestionLimit: number; resultEmail: string; expiresAt: string;
};
export type Room = Omit<RoomSettings, 'resultEmail' | 'reason'> & {
  reason: string | null; id: string; inviteCode: string; createdAt: string; retentionExpiresAt: string; candidateReviewRequired: boolean;
  version: number; status: 'OPEN' | 'CLOSED'; serverTime: string; ownerNickname?: string | null;
};
export type RoomMe = { nickname: string | null; username:string|null; role: 'OWNER' | 'PARTICIPANT'; currentCandidateCount: number; remainingSuggestions: number; canContribute: boolean };
export type Invite = { code: string; status: 'OPEN' | 'CLOSED'; title?: string; participantAuthLevel?: 'LENIENT' | 'STRICT'; expiresAt?: string; nickname?: string | null; roomId: string | null; isOwner: boolean; requiresSocialLogin?: boolean; requiresGoogle: boolean };
export type Coordinates = { latitude: number; longitude: number };
export type PlaceSelection = Coordinates & { source: 'KAKAO' | 'MANUAL'; address: string; placeName: string | null;
  kakaoPlaceId: string | null; categoryName: string | null; selectionToken: string };
export type Candidate = Coordinates & { id: string; address: string; addressDetail: string | null; placeName: string | null;
  recommendationReason: string | null; source: 'KAKAO' | 'MANUAL'; categoryName: string | null; isAnonymous: boolean;
  recommenderName: string; isMine: boolean; upCount: number; downCount: number; myVote: 'UP' | 'DOWN' | null;
  createdAt: string; deleted: boolean; reviewStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  mapUrl: string; directionsUrl: string };
export type CandidateVoters = { candidateId: string; upVoters: string[]; downVoters: string[] };
export type ResultCandidate = Coordinates & { address: string; addressDetail: string | null; placeName: string | null;
  recommendationReason: string | null; isAnonymous: boolean; recommenderName: string; createdAt: string; mapUrl: string;
  rank?: number; upCount?: number; downCount?: number; isSelected?: boolean };
export type RoomResult = { status: 'PROCESSING' } | { status: 'READY'; roomTitle?: string;
  expiresAt?: string; finalizedAt?: string; candidates: ResultCandidate[];
  participantCount?: number; voterCount?: number; candidateCount?: number; totalUpCount?: number; totalDownCount?: number };
