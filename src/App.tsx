import { useEffect, useState } from 'react';
import { getHealth } from './api/health';
import type { Health } from './api/health';
import { Link } from 'react-router-dom';
import { LegacyIdentities } from './components/LegacyIdentities';
import { Brand, PinIcon } from './components/Brand';
import { MapPreview } from './components/MapPreview';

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

  const unavailable = failed || health?.status === 'unavailable';

  return (
    <div className="page home-page">
      <header className="site-header">
        <Brand />
        <nav className="header-nav"><Link className="header-action rooms-action" to="/my-rooms">내 모임</Link></nav>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <h1>어디서 만날까?<br />이제 <em>함께 정해요.</em></h1>
            <p className="hero-description">지도에 장소를 모으고, 투표로 만날 곳을 정해요.</p>
            <div className="hero-actions">
              <Link className="primary-button" to="/rooms/new">모임방 만들기 <span aria-hidden="true">↗</span></Link>
              <Link className="secondary-button" to="/join">초대 코드로 입장</Link>
            </div>
          </div>
          <MapPreview />
        </section>

        <LegacyIdentities/>
        <section className="steps" aria-label="모임 장소를 정하는 방법">
          <article><span className="step-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></svg></span><div><h2>모임을 만들고</h2><p>초대 링크나 코드를 공유해요.</p></div></article>
          <article><span className="step-icon"><PinIcon /></span><div><h2>장소를 추천하고</h2><p>후보와 추천 이유를 지도에 모아요.</p></div></article>
          <article><span className="step-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="m8 12 3 3 5-6" strokeLinecap="round" strokeLinejoin="round" /></svg></span><div><h2>투표로 정해요</h2><p>의견을 모아 만날 곳을 골라요.</p></div></article>
        </section>

        {unavailable && <section className="system-status" aria-label="서비스 연결 상태">
          <p role="status">서비스에 연결하지 못했어요. 잠시 후 다시 확인해 주세요.</p>
          <button className="secondary-button" onClick={() => setAttempt((value) => value + 1)}>다시 확인</button>
        </section>}
      </main>

      <footer><span>모일곳</span><p>좋은 만남의 시작, 함께 고른 장소.</p></footer>
    </div>
  );
}
