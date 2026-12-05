import { useEffect, useRef } from 'react';
import type { Candidate } from '../api/client';

export function VoteControls({ candidate, canVote, busy, onVote }: {
  candidate: Candidate; canVote: boolean; busy: boolean;
  onVote: (candidate: Candidate, value: 'UP' | 'DOWN' | null) => void;
}) {
  const previousVote = useRef(candidate.myVote);
  const upCount = useRef<HTMLSpanElement>(null);
  const downCount = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const before = previousVote.current;
    const after = candidate.myVote;
    previousVote.current = after;
    if (before === after || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const keyframes = [{ transform: 'translateY(3px)', opacity: .65 }, { transform: 'translateY(0)', opacity: 1 }];
    const timing = { duration: 180, easing: 'ease-out' };
    const up = before === 'UP' || after === 'UP' ? upCount.current?.animate(keyframes, timing) : undefined;
    const down = before === 'DOWN' || after === 'DOWN' ? downCount.current?.animate(keyframes, timing) : undefined;
    return () => { up?.cancel(); down?.cancel(); };
  }, [candidate.myVote]);

  return <div className="vote-controls" role="group" aria-label={`${candidate.placeName || candidate.address} 투표`}>
    <button type="button" className="vote-button" aria-pressed={candidate.myVote === 'UP'} disabled={!canVote || busy}
      onClick={() => onVote(candidate, candidate.myVote === 'UP' ? null : 'UP')}>추천 <span ref={upCount}>{candidate.upCount}</span></button>
    <button type="button" className="vote-button down" aria-pressed={candidate.myVote === 'DOWN'} disabled={!canVote || busy}
      onClick={() => onVote(candidate, candidate.myVote === 'DOWN' ? null : 'DOWN')}>비추천 <span ref={downCount}>{candidate.downCount}</span></button>
  </div>;
}
