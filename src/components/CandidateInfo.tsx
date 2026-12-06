import type { Candidate, Coordinates } from '../api/client';
import type { CandidateRoutes } from '../api/routes';
import { VoteControls } from './VoteControls';
import { VotersButton } from './CandidateVoters';

export function directionsLink(candidate: Candidate, position: Coordinates | null) {
  if (!position) return candidate.directionsUrl;
  return `https://map.kakao.com/link/from/${encodeURIComponent('현재 위치')},${position.latitude},${position.longitude}/to/${encodeURIComponent(candidate.placeName || candidate.address)},${candidate.latitude},${candidate.longitude}`;
}
const travelModes = [['transit', '대중교통'], ['driving', '자동차'], ['walking', '도보']] as const;

function formatDistance(meters: number) {
  return meters < 1000 ? `${meters.toLocaleString('ko-KR')} m`
    : `${(meters / 1000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })} km`;
}

function formatDuration(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours}시간${remainder ? ` ${remainder}분` : ''}` : `${minutes}분`;
}

function RouteEstimates({ routes }: { routes?: CandidateRoutes }) {
  return <table className="place-route-table" aria-label="내 위치에서 후보 장소까지의 이동 거리와 시간" aria-busy={!routes}>
    <thead><tr><th scope="col">이동 수단</th><th scope="col">거리</th><th scope="col">예상 시간</th></tr></thead>
    <tbody>{travelModes.map(([mode, label]) => {
      const route = routes?.[mode];
      return <tr key={mode}>
        <th scope="row">{label}</th>
        {route && route !== 'unavailable' ? <><td>{formatDistance(route.distanceMeters)}</td><td>{formatDuration(route.durationSeconds)}</td></>
          : <td colSpan={2}>{route === null ? '경로 없음' : route === 'unavailable' ? '조회 실패' : '조회 중…'}</td>}
      </tr>;
    })}</tbody>
  </table>;
}

export function CandidateInfo({ candidate, position, routes, onClose, onDelete, onVote, canVote = false, votersPublic = false, onShowVoters }: { candidate: Candidate; position: Coordinates | null;
  routes?: CandidateRoutes;
  onClose?: () => void; onDelete?: (candidate: Candidate) => void;
  onVote?: (candidate: Candidate, value: Candidate['myVote']) => void; canVote?: boolean; votersPublic?: boolean; onShowVoters?: (candidate: Candidate) => void }) {
  return <article className="candidate-info">
    {onClose && <button className="info-close" aria-label="장소 정보 닫기" onClick={onClose}>×</button>}
    <span className="place-category">{candidate.categoryName || '추천 장소'}</span>
    <h2><a href={candidate.mapUrl} target="_blank" rel="noopener noreferrer">{candidate.placeName || candidate.address} ↗</a></h2>
    <p className="place-address">{candidate.address}{candidate.addressDetail && ` · ${candidate.addressDetail}`}</p>
    <div className="place-routes" aria-live="polite">
      {position ? <RouteEstimates routes={routes} /> : <p>이동 거리와 시간을 보려면 지도에서 내 위치를 설정해 주세요.</p>}
    </div>
    {candidate.recommendationReason && <p className="place-reason">{candidate.recommendationReason}</p>}
    <div className="place-author">{candidate.isAnonymous ? '익명 추천' : `${candidate.recommenderName}님의 추천`}{candidate.isMine && <span>내 장소</span>}</div>
    {onVote && <VoteControls candidate={candidate} canVote={canVote} onVote={onVote} />}
    {onShowVoters && <VotersButton candidate={candidate} isPublic={votersPublic} onClick={() => onShowVoters(candidate)} />}
    <div className="info-actions"><a className="primary-button" href={directionsLink(candidate, position)} target="_blank" rel="noopener noreferrer">길찾기 ↗</a>
      <a className="secondary-button" href={candidate.mapUrl} target="_blank" rel="noopener noreferrer">카카오맵 보기 ↗</a>
      {candidate.isMine && onDelete && <button className="text-button delete-link" onClick={() => onDelete(candidate)}>삭제</button>}</div>
  </article>;
}
