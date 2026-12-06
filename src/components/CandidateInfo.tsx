import type { Candidate, Coordinates } from '../api/client';
import { formatTransitRoute } from '../api/transit';
import type { TransitResult } from '../api/transit';
import { VoteControls } from './VoteControls';
import { VotersButton } from './CandidateVoters';

export function directionsLink(candidate: Candidate, position: Coordinates | null) {
  if (!position) return candidate.directionsUrl;
  return `https://map.kakao.com/link/from/${encodeURIComponent('현재 위치')},${position.latitude},${position.longitude}/to/${encodeURIComponent(candidate.placeName || candidate.address)},${candidate.latitude},${candidate.longitude}`;
}
export function CandidateInfo({ candidate, position, transit, onClose, onDelete, onVote, canVote = false, votersPublic = false, onShowVoters }: { candidate: Candidate; position: Coordinates | null;
  transit?: TransitResult;
  onClose?: () => void; onDelete?: (candidate: Candidate) => void;
  onVote?: (candidate: Candidate, value: Candidate['myVote']) => void; canVote?: boolean; votersPublic?: boolean; onShowVoters?: (candidate: Candidate) => void }) {
  return <article className="candidate-info">
    {onClose && <button className="info-close" aria-label="장소 정보 닫기" onClick={onClose}>×</button>}
    <span className="place-category">{candidate.categoryName || '추천 장소'}</span>
    <h2><a href={candidate.mapUrl} target="_blank" rel="noopener noreferrer">{candidate.placeName || candidate.address} ↗</a></h2>
    <p className="place-address">{candidate.address}{candidate.addressDetail && ` · ${candidate.addressDetail}`}</p>
    <p className="place-transit" role="status">
      <strong>대중교통</strong>
      <span>{!position ? '지도에서 내 위치를 설정해 주세요'
        : transit === undefined ? '경로를 찾고 있어요…'
        : transit === null ? '이용 가능한 경로가 없어요'
        : transit === 'unavailable' ? '경로를 확인하지 못했어요'
        : formatTransitRoute(transit)}</span>
    </p>
    {candidate.recommendationReason && <p className="place-reason">{candidate.recommendationReason}</p>}
    <div className="place-author">{candidate.isAnonymous ? '익명 추천' : `${candidate.recommenderName}님의 추천`}{candidate.isMine && <span>내 장소</span>}</div>
    {onVote && <VoteControls candidate={candidate} canVote={canVote} onVote={onVote} />}
    {onShowVoters && <VotersButton candidate={candidate} isPublic={votersPublic} onClick={() => onShowVoters(candidate)} />}
    <div className="info-actions"><a className="primary-button" href={directionsLink(candidate, position)} target="_blank" rel="noopener noreferrer">길찾기 ↗</a>
      <a className="secondary-button" href={candidate.mapUrl} target="_blank" rel="noopener noreferrer">카카오맵 보기 ↗</a>
      {candidate.isMine && onDelete && <button className="text-button delete-link" onClick={() => onDelete(candidate)}>삭제</button>}</div>
  </article>;
}
