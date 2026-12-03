import type { Candidate } from '../api/client';

export function VoteControls({ candidate, canVote, busy, onVote }: {
  candidate: Candidate; canVote: boolean; busy: boolean;
  onVote: (candidate: Candidate, value: 'UP' | 'DOWN' | null) => void;
}) {
  return <div className="vote-controls" aria-label={`${candidate.placeName || candidate.address} 투표`}>
    <button type="button" className="vote-button" aria-pressed={candidate.myVote === 'UP'} disabled={!canVote || busy}
      onClick={() => onVote(candidate, candidate.myVote === 'UP' ? null : 'UP')}>추천 <span>{candidate.upCount}</span></button>
    <button type="button" className="vote-button down" aria-pressed={candidate.myVote === 'DOWN'} disabled={!canVote || busy}
      onClick={() => onVote(candidate, candidate.myVote === 'DOWN' ? null : 'DOWN')}>비추천 <span>{candidate.downCount}</span></button>
  </div>;
}
