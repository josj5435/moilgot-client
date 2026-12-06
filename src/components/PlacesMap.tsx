import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Candidate, Coordinates } from '../api/client';
import { kakaoKey, loadKakao } from '../api/kakao';
import type { KakaoMap, KakaoMaps, Clusterer, MapOverlay } from '../api/kakao';
import { useCandidateRoutes } from '../api/routes';
import { CandidateInfo } from './CandidateInfo';
import { MapLocationPicker } from './MapLocationPicker';

const mobileMapQuery = '(max-width: 700px)';
const desktopMarkerQuery = '(min-width: 701px) and (hover: hover) and (pointer: fine)';

export const PlacesMap = memo(function PlacesMap({ roomId, candidates, selected, position, onPositionChange, onSelect, onDelete, onVote, canVote, votersPublic, onShowVoters, voteError }:
  { roomId: string; candidates: Candidate[]; selected: string | null; position: Coordinates | null; onSelect: (id: string | null) => void;
    onPositionChange: (position: Coordinates) => void;
    onDelete?: (candidate: Candidate) => void; onVote: (candidate: Candidate, value: 'UP' | 'DOWN' | null) => void;
    votersPublic: boolean; onShowVoters: (candidate: Candidate) => void;
    canVote: boolean; voteError: string }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<KakaoMap | null>(null);
  const mapsRef = useRef<KakaoMaps | null>(null);
  const clusterRef = useRef<Clusterer | null>(null);
  const infoBoxRef = useRef<HTMLDivElement>(null);
  const didFit = useRef(false);
  const labelsRef = useRef(new Map<string, { candidate: Candidate; button: HTMLButtonElement }>());
  const clearMarkers = useRef<(() => void) | null>(null);
  const selectRef = useRef(onSelect); selectRef.current = onSelect;
  const hoveredCandidate = useRef<string | null>(null);
  const leaveTimer = useRef<number | null>(null);
  const markerLeaveTimer = useRef<number | null>(null);
  const exitTimer = useRef<number | null>(null);
  const [exitingId, setExitingId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [locationOpen, setLocationOpen] = useState(false);
  function cancelClose() {
    if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = null;
    if (markerLeaveTimer.current !== null) window.clearTimeout(markerLeaveTimer.current);
    markerLeaveTimer.current = null;
    if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    exitTimer.current = null;
    setExitingId(null);
  }
  function showHoveredCandidate(id: string) {
    cancelClose();
    hoveredCandidate.current = id;
    selectRef.current(id);
  }
  function beginExit(id: string) {
    if (hoveredCandidate.current !== id) return;
    if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = null;
    if (markerLeaveTimer.current !== null) window.clearTimeout(markerLeaveTimer.current);
    markerLeaveTimer.current = null;
    hoveredCandidate.current = null;
    setExitingId(id);
    selectRef.current(null);
    exitTimer.current = window.setTimeout(() => {
      exitTimer.current = null;
      setExitingId((current) => current === id ? null : current);
    }, 200);
  }
  function scheduleBoxClose(id: string) {
    if (hoveredCandidate.current !== id) return;
    if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => {
      leaveTimer.current = null;
      beginExit(id);
    }, 2000);
  }
  function leaveMarker(id: string) {
    if (hoveredCandidate.current !== id) return;
    if (leaveTimer.current !== null) return;
    if (markerLeaveTimer.current !== null) window.clearTimeout(markerLeaveTimer.current);
    markerLeaveTimer.current = window.setTimeout(() => {
      markerLeaveTimer.current = null;
      if (infoBoxRef.current?.matches(':hover')) return;
      beginExit(id);
    }, 200);
  }
  useEffect(() => () => {
    if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    if (markerLeaveTimer.current !== null) window.clearTimeout(markerLeaveTimer.current);
    if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
  }, []);
  useEffect(() => { if (selected) cancelClose(); }, [selected]);
  useEffect(() => {
    let active = true;
    setError(''); setReady(false); didFit.current = false;
    loadKakao().then((maps) => {
      if (!active || !container.current) return;
      mapsRef.current = maps;
      mapRef.current = new maps.Map(container.current, { center: new maps.LatLng(37.5665, 126.978), level: 5 });
      clusterRef.current = new maps.MarkerClusterer({ map: mapRef.current, averageCenter: true, minLevel: 6 });
      setReady(true);
    }).catch(() => { if (active) setError(kakaoKey
      ? '카카오 지도를 불러오지 못했어요. 카카오디벨로퍼스에서 이 앱의 카카오맵 사용 설정이 켜져 있는지, JavaScript 키와 SDK 도메인이 맞는지 확인해 주세요.'
      : '카카오 지도 키가 설정되지 않아 지도를 표시할 수 없어요. 후보는 목록에서 확인할 수 있습니다.'); });
    return () => {
      active = false;
      clearMarkers.current?.();
      clearMarkers.current = null;
      clusterRef.current = null;
      mapRef.current = null;
      mapsRef.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !container.current) return;
    const observer = new ResizeObserver(() => map.relayout());
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [ready]);
  useLayoutEffect(() => {
    const map = mapRef.current, maps = mapsRef.current, cluster = clusterRef.current;
    if (!ready || !map || !maps || !cluster) return;
    const labels = labelsRef.current;
    const locationsChanged = labels.size !== candidates.length || candidates.some((candidate) => {
      const previous = labels.get(candidate.id)?.candidate;
      return !previous || previous.latitude !== candidate.latitude || previous.longitude !== candidate.longitude ||
        previous.placeName !== candidate.placeName || previous.address !== candidate.address || previous.mapUrl !== candidate.mapUrl;
    });

    // A vote can change ranking, but the existing marker and its hover handlers are still valid.
    if (locationsChanged) {
      clearMarkers.current?.();
      const overlays: MapOverlay[] = [];
      const listeners: (() => void)[] = [];
      const desktopMarker = window.matchMedia(desktopMarkerQuery);
      const markers = candidates.map((candidate, index) => {
        const point = new maps.LatLng(candidate.latitude, candidate.longitude);
        const marker = new maps.Marker({ position: point, title: candidate.placeName || candidate.address });
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'candidate-marker';
        button.textContent = String(index + 1);
        labels.set(candidate.id, { candidate, button });
        button.setAttribute('aria-label', `${candidate.placeName || candidate.address} 정보 보기`);
        const hover = () => { if (!button.disabled && desktopMarker.matches) showHoveredCandidate(candidate.id); };
        const leave = () => { if (desktopMarker.matches) leaveMarker(candidate.id); };
        button.onmouseenter = hover;
        button.onmouseleave = leave;
        button.onfocus = () => selectRef.current(candidate.id);
        button.onclick = () => {
          selectRef.current(candidate.id);
          if (desktopMarker.matches) window.open(candidate.mapUrl, '_blank', 'noopener,noreferrer');
        };
        const overlay = new maps.CustomOverlay({ position: point, content: button, yAnchor: 1.45, zIndex: 3 });
        overlays.push(overlay);
        const click = () => button.click();
        maps.event.addListener(marker, 'mouseover', hover); maps.event.addListener(marker, 'mouseout', leave); maps.event.addListener(marker, 'click', click);
        listeners.push(() => { maps.event.removeListener(marker, 'mouseover', hover); maps.event.removeListener(marker, 'mouseout', leave); maps.event.removeListener(marker, 'click', click); });
        return marker;
      });
      cluster.addMarkers(markers);
      const showLabels = () => overlays.forEach((overlay) => overlay.setMap(map.getLevel() < 6 ? map : null));
      showLabels();
      maps.event.addListener(map, 'zoom_changed', showLabels);
      clearMarkers.current = () => {
        cluster.clear();
        overlays.forEach((overlay) => overlay.setMap(null));
        listeners.forEach((remove) => remove());
        maps.event.removeListener(map, 'zoom_changed', showLabels);
        labels.clear();
      };
    } else {
      candidates.forEach((candidate, index) => {
        const button = labels.get(candidate.id)?.button;
        const number = String(index + 1);
        if (button && button.textContent !== number) button.textContent = number;
      });
    }
    if (!didFit.current && candidates.length && !position && !locationOpen) {
      const bounds = new maps.LatLngBounds(); candidates.forEach((candidate) => bounds.extend(new maps.LatLng(candidate.latitude, candidate.longitude)));
      map.setBounds(bounds); didFit.current = true;
    }
  }, [candidates, ready, position, locationOpen]);
  useLayoutEffect(() => {
    labelsRef.current.forEach(({ button }, id) => {
      const pressed = String(id === selected);
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
      button.disabled = locationOpen;
    });
  }, [selected, candidates, ready, locationOpen]);
  // Hover selects information without moving the map. Explicit list selection uses focusCandidate below.
  const activeCandidate = locationOpen ? undefined : candidates.find((candidate) => candidate.id === selected)
    ?? candidates.find((candidate) => candidate.id === exitingId);
  const activeId = activeCandidate?.id;
  const routes = useCandidateRoutes(roomId, activeId, position, selected === activeId);
  const latitude = activeCandidate?.latitude;
  const longitude = activeCandidate?.longitude;
  useLayoutEffect(() => {
    const box = infoBoxRef.current;
    const canvas = container.current;
    const map = mapRef.current;
    const maps = mapsRef.current;
    if (!activeId || latitude === undefined || longitude === undefined || !box || !canvas) return;
    if (!map || !maps || !ready) return;
    const mobileMap = window.matchMedia(mobileMapQuery);
    const place = () => {
      if (mobileMap.matches) return;
      const point = map.getProjection().containerPointFromCoords(new maps.LatLng(latitude, longitude));
      const canvasBounds = canvas.getBoundingClientRect();
      const label = labelsRef.current.get(activeId)?.button;
      const labelBounds = map.getLevel() < 6 && label?.isConnected ? label.getBoundingClientRect() : null;
      const hasLabel = Boolean(labelBounds?.width && labelBounds.height);
      const markerX = hasLabel && labelBounds ? labelBounds.left + labelBounds.width / 2 - canvasBounds.left : point.x;
      const markerTop = hasLabel && labelBounds ? labelBounds.top - canvasBounds.top : point.y - 36;
      const markerBottom = hasLabel && labelBounds ? labelBounds.bottom - canvasBounds.top : point.y;
      if (markerX < 0 || markerX > canvas.clientWidth || markerBottom < 0 || markerTop > canvas.clientHeight) {
        box.style.setProperty('--info-visibility', 'hidden');
        return;
      }
      const gap = 8, edge = 12;
      const aboveSpace = Math.max(0, markerTop - gap - edge);
      const belowSpace = Math.max(0, canvas.clientHeight - markerBottom - gap - edge);
      const fullHeight = box.scrollHeight;
      const above = aboveSpace >= fullHeight || (aboveSpace >= belowSpace && belowSpace < fullHeight);
      const available = above ? aboveSpace : belowSpace;
      const height = Math.min(fullHeight, available);
      const left = Math.max(edge, Math.min(markerX - box.offsetWidth / 2, canvas.clientWidth - box.offsetWidth - edge));
      box.style.setProperty('--info-left', `${left}px`);
      box.style.setProperty('--info-top', `${above ? markerTop - gap - height : markerBottom + gap}px`);
      box.style.setProperty('--info-max-height', `${available}px`);
      box.style.setProperty('--info-visibility', 'visible');
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(canvas);
    mobileMap.addEventListener('change', place);
    maps.event.addListener(map, 'center_changed', place);
    maps.event.addListener(map, 'zoom_changed', place);
    return () => {
      observer.disconnect();
      mobileMap.removeEventListener('change', place);
      maps.event.removeListener(map, 'center_changed', place);
      maps.event.removeListener(map, 'zoom_changed', place);
    };
  }, [activeId, latitude, longitude, ready]);
  useEffect(() => {
    const containerElement = container.current;
    function focus(event: Event) {
      cancelClose(); hoveredCandidate.current = null;
      const candidate = labelsRef.current.get((event as CustomEvent<string>).detail)?.candidate;
      if (candidate && mapRef.current && mapsRef.current) { mapRef.current.setLevel(3); mapRef.current.panTo(new mapsRef.current.LatLng(candidate.latitude, candidate.longitude)); }
    }
    containerElement?.addEventListener('focusCandidate', focus);
    return () => containerElement?.removeEventListener('focusCandidate', focus);
  }, []);
  return <section className="places-map" aria-label="추천 장소 지도">
    <div ref={container} id="places-map-canvas" className="map-canvas" tabIndex={locationOpen ? 0 : undefined}
      role={locationOpen ? 'group' : undefined} aria-label={locationOpen ? '위치를 지정할 지도' : undefined} />
    {!ready && <div className="map-state"><span className="large-pin">⌖</span><h2>{error ? '함께 고를 장소' : '지도를 불러오고 있어요'}</h2><p>{error || '잠시만 기다려 주세요.'}</p>{kakaoKey && error && <button className="secondary-button" onClick={() => setAttempt((value) => value + 1)}>다시 불러오기</button>}</div>}
    <div className="map-toolbar"><span className="map-count">추천 장소 {candidates.length}개</span></div>
    <MapLocationPicker map={ready ? mapRef.current : null} maps={ready ? mapsRef.current : null} position={position}
      onOpenChange={(open) => {
        setLocationOpen(open);
        if (open) { cancelClose(); hoveredCandidate.current = null; onSelect(null); }
      }}
      onConfirm={(next) => { didFit.current = true; onPositionChange(next); }} />
    {voteError && <p className="map-vote-error" role="alert">{voteError}</p>}
    {activeCandidate && <div ref={infoBoxRef} className={`map-info-box ${ready ? 'map-info-positioned' : ''} ${exitingId === activeCandidate.id && selected !== activeCandidate.id ? 'closing' : ''}`} key={activeCandidate.id}
      onMouseEnter={() => { if (window.matchMedia(desktopMarkerQuery).matches) showHoveredCandidate(activeCandidate.id); }}
      onMouseLeave={() => scheduleBoxClose(activeCandidate.id)}
      onFocusCapture={() => { if (exitingId === activeCandidate.id) showHoveredCandidate(activeCandidate.id); }}>
      <CandidateInfo candidate={activeCandidate} position={position} routes={routes} onClose={() => { cancelClose(); hoveredCandidate.current = null; onSelect(null); }}
        onDelete={onDelete} onVote={onVote} canVote={canVote} votersPublic={votersPublic} onShowVoters={onShowVoters} />
    </div>}
    {ready && !candidates.length && !locationOpen && <p className="map-empty-tip">첫 번째 장소를 추천해 보세요.</p>}
  </section>;
});
