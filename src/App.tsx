import { useEffect, useState } from 'react';
import { getHealth } from './api/health';
import type { Health } from './api/health';
import { Link } from 'react-router-dom';
import { LegacyIdentities } from './components/LegacyIdentities';

function Pin({ className = '' }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 21s7-6 7-12A7 7 0 0 0 5 9c0 6 7 12 7 12Z" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="9" r="2.4" stroke="currentColor" strokeWidth="1.8" /></svg>;
}

function IllustrationPin({ className }: { className: string }) {
  return (
    <svg className={`art-pin ${className}`} viewBox="0 0 56 72" aria-hidden="true">
      <path d="M28 4A24 24 0 0 0 4 28c0 17 24 39 24 39s24-22 24-39A24 24 0 0 0 28 4Z" fill="currentColor" stroke="#f5f7ed" strokeWidth="6" strokeLinejoin="round" />
      <circle cx="28" cy="28" r="7" fill="none" stroke="#fff" strokeWidth="3" />
    </svg>
  );
}

export function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setHealth(null);
    setFailed(false);
    getHealth(controller.signal).then(setHealth).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [attempt]);

  const ready = health?.status === 'ready';
  const status = ready ? '모임방을 시작할 준비가 되었어요' : failed || health ? '서비스 연결을 확인해 주세요' : '서비스에 연결하고 있어요';

  return (
    <div className="page">
      <header className="site-header">
        <a className="brand" href="/" aria-label="모일곳 홈"><span className="brand-icon"><Pin /></span>모일곳<span className="brand-en">MOILGOT</span></a>
        <Link className="stage-badge" to="/join">초대 코드로 입장</Link>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span /> 함께 고르는, 우리 모임의 장소</p>
            <h1>어디서 만날까?<br />이제 <em>함께 정해요.</em></h1>
            <p className="hero-description">마음에 드는 장소를 모으고, 서로의 생각을 더해요.<br className="desktop-break" />초대부터 장소 결정까지, 하나의 모임방에서.</p>
            <div className="actions">
              <Link className="primary-button" to="/rooms/new">모임방 만들기 <span aria-hidden="true">↗</span></Link>
              <Link className="secondary-button" to="/join">초대 코드로 입장</Link>
              <Link className="secondary-button" to="/my-rooms">내 모임 보기</Link>
            </div>
            <p className="coming-soon">다섯 글자 코드나 링크로 간편하게 초대하세요.</p>
          </div>

          <div className="map-art" aria-hidden="true">
            <div className="map-grid" /><div className="map-park park-one" /><div className="map-park park-two" />
            <div className="map-river" /><div className="map-road road-one" /><div className="map-road road-two" />
            <span className="map-caption">OUR NEXT MEETUP</span>
            <IllustrationPin className="pin-one" /><IllustrationPin className="pin-two" />
            <div className="place-preview"><span className="preview-icon">☕</span><div><small>우리의 다음 모임 장소</small><strong>함께 골라볼까요?</strong></div><span className="preview-votes">♡ 12</span></div>
            <div className="map-note"><span /> 당신의 추천을 기다리고 있어요</div>
          </div>
        </section>

        <LegacyIdentities/>
        <section className="steps" aria-label="모임 장소를 정하는 방법">
          <article><span className="step-number">01</span><h2>모임을 만들고</h2><p>초대 코드나 링크로<br />함께할 사람들을 모아요.</p></article>
          <article><span className="step-number">02</span><h2>장소를 추천하고</h2><p>지도에서 후보를 찾아<br />추천 이유를 나눠요.</p></article>
          <article><span className="step-number">03</span><h2>투표로 정해요</h2><p>모두의 의견을 모아<br />만날 장소를 결정해요.</p></article>
        </section>

        <section className={`system-status ${ready ? 'is-ready' : ''}`} aria-label="개발 환경 상태" aria-live="polite">
          <div className="status-summary"><span className="status-dot" /><div><strong>{status}</strong><p>{ready ? '새 모임을 만들거나 초대 코드로 참여하세요.' : '잠시 후 다시 확인해 주세요.'}</p></div></div>
          <div className="status-details"><button onClick={() => setAttempt((value) => value + 1)}>다시 확인</button></div>
        </section>
      </main>

      <footer><span>모일곳</span><p>좋은 만남의 시작, 함께 고른 장소.</p><small>지도 이미지는 서비스 소개용 일러스트입니다.</small></footer>
    </div>
  );
}
