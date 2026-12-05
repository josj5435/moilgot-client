import type { Candidate, Coordinates } from '../api/client';
import { VoteControls } from './VoteControls';
import { VotersButton } from './CandidateVoters';

export function directionsLink(candidate: Candidate, position: Coordinates | null) {
  if (!position) return candidate.directionsUrl;
  return `https://map.kakao.com/link/from/${encodeURIComponent('현재 위치')},${position.latitude},${position.longitude}/to/${encodeURIComponent(candidate.placeName || candidate.address)},${candidate.latitude},${candidate.longitude}`;
}
export function CandidateInfo({ candidate, position, onClose, onDelete, onVote, canVote = false, votersPublic = false, onShowVoters, pendingVote }: { candidate: Candidate; position: Coordinates | null;
  onClose?: () => void; onDelete?: (candidate: Candidate) => void;
  onVote?: (candidate: Candidate, value: Candidate['myVote']) => void; canVote?: boolean; votersPublic?: boolean; onShowVoters?: (candidate: Candidate) => void; pendingVote?: Candidate['myVote'] }) {
  return <article className="candidate-info">
    {onClose && <button className="info-close" aria-label="장소 정보 닫기" onClick={onClose}>×</button>}
    <span className="place-category">{candidate.categoryName || '추천 장소'}</span>
    <h2><a href={candidate.mapUrl} target="_blank" rel="noopener noreferrer">{candidate.placeName || candidate.address} ↗</a></h2>
    <p className="place-address">{candidate.address}{candidate.addressDetail && ` · ${candidate.addressDetail}`}</p>
    {candidate.recommendationReason && <p className="place-reason">{candidate.recommendationReason}</p>}
    <div className="place-author">{candidate.isAnonymous ? '익명 추천' : `${candidate.recommenderName}님의 추천`}{candidate.isMine && <span>내 장소</span>}</div>
    {onVote && <VoteControls candidate={candidate} canVote={canVote} pendingVote={pendingVote} onVote={onVote} />}
    {onShowVoters && <VotersButton candidate={candidate} isPublic={votersPublic} onClick={() => onShowVoters(candidate)} />}
    <div className="info-actions"><a className="primary-button" href={directionsLink(candidate, position)} target="_blank" rel="noopener noreferrer">길찾기 ↗</a>
      <a className="secondary-button" href={candidate.mapUrl} target="_blank" rel="noopener noreferrer">카카오맵 보기 ↗</a>
      {candidate.isMine && onDelete && <button className="text-button delete-link" onClick={() => onDelete(candidate)}>삭제</button>}</div>
  </article>;
}
