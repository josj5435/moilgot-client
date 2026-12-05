import { useEffect, useRef } from 'react';
import type { Candidate } from '../api/client';

export function VoteControls({ candidate, canVote, pendingVote, onVote }: {
  candidate: Candidate; canVote: boolean; pendingVote?: Candidate['myVote'];
  onVote: (candidate: Candidate, value: Candidate['myVote']) => void;
}) {
  const saving = pendingVote !== undefined;
  const displayedVote = saving ? pendingVote : candidate.myVote;
  const displayedUpCount = candidate.upCount + Number(displayedVote === 'UP') - Number(candidate.myVote === 'UP');
  const displayedDownCount = candidate.downCount + Number(displayedVote === 'DOWN') - Number(candidate.myVote === 'DOWN');
  const previousVote = useRef(displayedVote);
  const upCount = useRef<HTMLSpanElement>(null);
  const downCount = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const before = previousVote.current;
    const after = displayedVote;
    previousVote.current = after;
    if (before === after || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const keyframes = [{ transform: 'translateY(3px)', opacity: .65 }, { transform: 'translateY(0)', opacity: 1 }];
    const timing = { duration: 180, easing: 'ease-out' };
    const up = before === 'UP' || after === 'UP' ? upCount.current?.animate(keyframes, timing) : undefined;
    const down = before === 'DOWN' || after === 'DOWN' ? downCount.current?.animate(keyframes, timing) : undefined;
    return () => { up?.cancel(); down?.cancel(); };
  }, [displayedVote]);

  function choose(value: 'UP' | 'DOWN') {
    if (!saving) onVote(candidate, displayedVote === value ? null : value);
  }

  return <div className="vote-controls" role="group" aria-label={`${candidate.placeName || candidate.address} 투표`}>
    <button type="button" className="vote-button" aria-pressed={displayedVote === 'UP'} disabled={!canVote} aria-disabled={saving || undefined}
      onClick={() => choose('UP')}>추천 <span ref={upCount}>{displayedUpCount}</span></button>
    <button type="button" className="vote-button down" aria-pressed={displayedVote === 'DOWN'} disabled={!canVote} aria-disabled={saving || undefined}
      onClick={() => choose('DOWN')}>비추천 <span ref={downCount}>{displayedDownCount}</span></button>
  </div>;
}
