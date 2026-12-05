import { useEffect, useState } from 'react';
import { PinIcon } from './Brand';

const places = [
  { id: 'cafe', name: '골목 카페', reason: '대화하기 편해요.', votes: 7 },
  { id: 'park', name: '강변 공원', reason: '함께 걷기 좋아요.', votes: 5 },
] as const;

export function MapPreview() {
  const [selected, setSelected] = useState<(typeof places)[number]['id']>('cafe');
  const [voted, setVoted] = useState(() => new Set<string>());
  const [demonstratedVote, setDemonstratedVote] = useState(false);
  const [interacted, setInteracted] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches || interacted) return;
    const timer = window.setTimeout(() => {
      if (!motion.matches) setDemonstratedVote(true);
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [interacted]);

  function toggleVote(id: string) {
    setInteracted(true);
    setVoted((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return <figure className={`map-demo ${interacted ? '' : 'map-demo-intro'}`} aria-label="장소 추천 미리보기">
    <div className="map-demo-stage">
      <div className="map-grid" aria-hidden="true" /><div className="map-park park-one" aria-hidden="true" />
      <div className="map-park park-two" aria-hidden="true" /><div className="map-river" aria-hidden="true" />
      <div className="map-road road-one" aria-hidden="true" /><div className="map-road road-two" aria-hidden="true" />
      <span className="map-demo-label">예시 지도</span>
      {places.map((place) => {
        const active = selected === place.id;
        const myVote = voted.has(place.id);
        const count = place.votes + Number(myVote) + Number(demonstratedVote && place.id === 'cafe');
        return <div className={`map-demo-spot map-demo-${place.id}${active ? ' selected' : ''}`} key={place.id}>
          <button type="button" className="map-demo-pin" aria-label={`${place.name} 보기`} aria-pressed={active}
            onClick={() => { setInteracted(true); setSelected(place.id); }}><PinIcon /></button>
          {active && <div className="map-demo-card">
            <strong>{place.name}</strong>
            <p>{place.reason}</p>
            <button type="button" className="map-demo-vote" aria-pressed={myVote} onClick={() => toggleVote(place.id)}>
              <span aria-hidden="true">{myVote ? '♥' : '♡'}</span> 추천 <span className="map-demo-count" key={count}>{count}</span>
            </button>
          </div>}
        </div>;
      })}
    </div>
    <figcaption><PinIcon /> 핀을 눌러 후보를 보고 투표해 보세요.</figcaption>
  </figure>;
}
