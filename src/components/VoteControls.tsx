import { useEffect, useRef } from 'react';
import type { Candidate } from '../api/client';

let voteAudioContext: AudioContext | undefined;

function playVoteSound(value: 'UP' | 'DOWN') {
  if (typeof AudioContext === 'undefined') return;

  try {
    if (!voteAudioContext || voteAudioContext.state === 'closed') {
      voteAudioContext = new AudioContext();
    }
    const context = voteAudioContext;
    if (context.state !== 'running') void context.resume().catch(() => {});

    const start = context.currentTime;
    const end = start + .13;
    const tone = context.createOscillator();
    const volume = context.createGain();
    const [startPitch, endPitch] = value === 'UP' ? [520, 780] : [390, 250];

    tone.frequency.setValueAtTime(startPitch, start);
    tone.frequency.exponentialRampToValueAtTime(endPitch, end);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(.09, start + .012);
    volume.gain.exponentialRampToValueAtTime(.001, end);
    tone.connect(volume);
    volume.connect(context.destination);
    tone.onended = () => {
      tone.disconnect();
      volume.disconnect();
    };
    tone.start(start);
    tone.stop(end);
  } catch {
    // Browsers may block audio in some environments.
  }
}

export function VoteControls({ candidate, canVote, onVote }: {
  candidate: Candidate; canVote: boolean;
  onVote: (candidate: Candidate, value: Candidate['myVote']) => void;
}) {
  const { myVote } = candidate;
  const previousVote = useRef(myVote);
  const upCount = useRef<HTMLSpanElement>(null);
  const downCount = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const before = previousVote.current;
    const after = myVote;
    previousVote.current = after;
    if (before === after || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const keyframes = [{ transform: 'translateY(3px)', opacity: .65 }, { transform: 'translateY(0)', opacity: 1 }];
    const timing = { duration: 180, easing: 'ease-out' };
    const up = before === 'UP' || after === 'UP' ? upCount.current?.animate(keyframes, timing) : undefined;
    const down = before === 'DOWN' || after === 'DOWN' ? downCount.current?.animate(keyframes, timing) : undefined;
    return () => { up?.cancel(); down?.cancel(); };
  }, [myVote]);

  function choose(value: 'UP' | 'DOWN') {
    onVote(candidate, myVote === value ? null : value);
    playVoteSound(value);
  }

  return <div className="vote-controls" role="group" aria-label={`${candidate.placeName || candidate.address} 투표`}>
    <button type="button" className="vote-button" aria-pressed={myVote === 'UP'} disabled={!canVote}
      onClick={() => choose('UP')}>추천 <span ref={upCount}>{candidate.upCount}</span></button>
    <button type="button" className="vote-button down" aria-pressed={myVote === 'DOWN'} disabled={!canVote}
      onClick={() => choose('DOWN')}>비추천 <span ref={downCount}>{candidate.downCount}</span></button>
  </div>;
}
