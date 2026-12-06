import { useEffect, useId, useRef, useState } from 'react';
import type { Coordinates } from '../api/client';
import type { KakaoMap, KakaoMaps, LatLng } from '../api/kakao';
import { readAccuratePosition } from '../api/geolocation';

type Setup =
  | { step: 'choose'; error?: string }
  | { step: 'detecting' }
  | { step: 'confirm'; position: Coordinates; accuracy: number }
  | { step: 'manual' };

const SUCCESS_MESSAGE = '현재 위치를 지도와 검색에 반영했어요.';

export function MapLocationPicker({ map, maps, position, onOpenChange, onConfirm }: {
  map: KakaoMap | null; maps: KakaoMaps | null; position: Coordinates | null;
  onOpenChange: (open: boolean) => void; onConfirm: (position: Coordinates) => void;
}) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [saved, setSaved] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const previousView = useRef<{ center: LatLng; level: number } | null>(null);
  const stopReading = useRef<(() => void) | null>(null);
  const panelId = useId();
  const headingId = useId();
  const step = setup?.step;
  const pin = setup?.step === 'confirm' ? setup.position : position;
  const manual = step === 'manual';

  useEffect(() => () => stopReading.current?.(), []);
  useEffect(() => { if (step) panel.current?.focus(); }, [step]);
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 1500);
    return () => window.clearTimeout(timer);
  }, [saved]);
  useEffect(() => {
    if (!map || !maps || !pin || manual) return;
    const dot = document.createElement('span');
    dot.className = 'map-location-pin';
    dot.setAttribute('aria-hidden', 'true');
    const overlay = new maps.CustomOverlay({
      position: new maps.LatLng(pin.latitude, pin.longitude), content: dot, yAnchor: .5, zIndex: 4,
    });
    overlay.setMap(map);
    return () => overlay.setMap(null);
  }, [map, maps, pin, manual]);
  useEffect(() => {
    if (!map || !manual) return;
    map.setKeyboardShortcuts(true);
    return () => map.setKeyboardShortcuts(false);
  }, [map, manual]);

  function close() {
    stopReading.current?.();
    stopReading.current = null;
    previousView.current = null;
    setSetup(null);
    onOpenChange(false);
    trigger.current?.focus();
  }

  function cancel() {
    const view = previousView.current;
    if (map && view) {
      map.setLevel(view.level);
      map.setCenter(view.center);
    }
    close();
  }

  function toggle() {
    if (setup) { cancel(); return; }
    if (!map) return;
    previousView.current = { center: map.getCenter(), level: map.getLevel() };
    setSaved(false);
    setSetup({ step: 'choose' });
    onOpenChange(true);
  }

  function detect() {
    if (!map || !maps) return;
    if (!navigator.geolocation) {
      setSetup({ step: 'choose', error: '이 브라우저에서는 자동으로 위치를 찾을 수 없어요.' });
      return;
    }
    setSetup({ step: 'detecting' });
    stopReading.current = readAccuratePosition(navigator.geolocation, ({ coords }) => {
      stopReading.current = null;
      map.setLevel(Math.min(map.getLevel(), 4));
      map.setCenter(new maps.LatLng(coords.latitude, coords.longitude));
      setSetup({
        step: 'confirm', accuracy: coords.accuracy,
        position: { latitude: coords.latitude, longitude: coords.longitude },
      });
    }, (error) => {
      stopReading.current = null;
      setSetup({ step: 'choose', error: error.code === error.PERMISSION_DENIED
        ? '위치 권한이 꺼져 있어요. 지도에서 직접 설정할 수 있어요.'
        : '자동으로 위치를 찾지 못했어요. 지도에서 직접 설정할 수 있어요.' });
    });
  }

  function apply(next: Coordinates) {
    if (!map || !maps) return;
    map.setCenter(new maps.LatLng(next.latitude, next.longitude));
    onConfirm(next);
    close();
    setSaved(true);
  }

  function applyMapCenter() {
    const center = map?.getCenter();
    if (center) apply({ latitude: center.getLat(), longitude: center.getLng() });
  }

  return <>
    <button type="button" ref={trigger} className="secondary-button map-location-trigger" disabled={!map}
      aria-expanded={Boolean(setup)} aria-controls={setup ? panelId : undefined} onClick={toggle}>
      ⌖ {position ? '내 위치 변경' : '현재 위치'}
    </button>
    {saved && <p className="location-message" role="status">{SUCCESS_MESSAGE}</p>}
    {manual && <div className="map-location-reticle" aria-hidden="true"><span /></div>}
    {setup && <section className="map-location-panel" id={panelId} aria-labelledby={headingId} ref={panel} tabIndex={-1}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); cancel(); } }}>
      <button type="button" className="info-close" aria-label="위치 설정 취소" onClick={cancel}>×</button>
      {setup.step === 'choose' && <>
        <h2 id={headingId}>내 위치 설정</h2>
        <p>장소 검색과 거리 계산에 쓸 위치를 정해 주세요. 경로를 조회할 때는 카카오맵과 카카오모빌리티에 위치가 전달돼요.</p>
        {setup.error && <p className="form-error" role="alert">{setup.error}</p>}
        <div className="map-location-actions">
          <button type="button" className="primary-button" onClick={detect}>자동 설정</button>
          <button type="button" className="secondary-button" onClick={() => setSetup({ step: 'manual' })}>직접 설정</button>
        </div>
      </>}
      {setup.step === 'detecting' && <h2 id={headingId} role="status">현재 위치를 찾고 있어요…</h2>}
      {setup.step === 'confirm' && <>
        <h2 id={headingId}>이 위치가 맞나요?</h2>
        <p>지도에 자동으로 찾은 위치를 표시했어요. 추정 오차 반경은 약 {Math.ceil(setup.accuracy).toLocaleString('ko-KR')} m예요.</p>
        <div className="map-location-actions">
          <button type="button" className="primary-button" onClick={() => apply(setup.position)}>맞아요</button>
          <button type="button" className="secondary-button" onClick={() => setSetup({ step: 'manual' })}>직접 설정</button>
        </div>
      </>}
      {setup.step === 'manual' && <>
        <h2 id={headingId}>지도에서 내 위치 지정</h2>
        <p>지도를 움직여 화면 가운데 표시를 원하는 위치에 맞춰 주세요.</p>
        <div className="map-location-actions">
          <button type="button" className="primary-button" onClick={applyMapCenter}>이 위치로 설정</button>
          <button type="button" className="secondary-button" onClick={detect}>자동으로 찾기</button>
        </div>
      </>}
    </section>}
  </>;
}
