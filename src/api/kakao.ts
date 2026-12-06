export type LatLng = { getLat(): number; getLng(): number };
export type KakaoMap = { panTo(position: LatLng): void; setCenter(position: LatLng): void; getCenter(): LatLng; setLevel(level: number): void;
  setKeyboardShortcuts(enabled: boolean): void;
  getLevel(): number; getProjection(): { containerPointFromCoords(position: LatLng): { x: number; y: number } };
  setBounds(bounds: { extend(position: LatLng): void }): void; relayout(): void };
export type MapMarker = { setMap(map: KakaoMap | null): void };
export type MapOverlay = MapMarker;
export type Clusterer = { addMarkers(markers: MapMarker[]): void; clear(): void };
export type KakaoMaps = {
  load(callback: () => void): void;
  LatLng: new (latitude: number, longitude: number) => LatLng;
  LatLngBounds: new () => { extend(position: LatLng): void };
  Map: new (element: HTMLElement, options: { center: LatLng; level: number }) => KakaoMap;
  Marker: new (options: { position: LatLng; title: string }) => MapMarker;
  CustomOverlay: new (options: { position: LatLng; content: HTMLElement; yAnchor: number; zIndex: number }) => MapOverlay;
  MarkerClusterer: new (options: { map: KakaoMap; averageCenter: boolean; minLevel: number }) => Clusterer;
  event: { addListener(target: object, event: string, callback: () => void): void;
    removeListener(target: object, event: string, callback: () => void): void };
};
declare global { interface Window { kakao?: { maps: KakaoMaps } } }
let loading: Promise<KakaoMaps> | null = null;
export const kakaoKey = (import.meta.env.VITE_KAKAO_MAP_JS_KEY as string | undefined)?.trim();
export function loadKakao(): Promise<KakaoMaps> {
  if (!kakaoKey) return Promise.reject(new Error('KAKAO_KEY_MISSING'));
  if (loading) return loading;
  loading = new Promise<KakaoMaps>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(kakaoKey)}&autoload=false&libraries=clusterer`;
    script.async = true;
    const timeout = window.setTimeout(() => fail(), 12000);
    function fail() { window.clearTimeout(timeout); script.remove(); reject(new Error('KAKAO_LOAD_FAILED')); }
    script.onerror = fail;
    script.onload = () => {
      if (!window.kakao?.maps) { fail(); return; }
      window.kakao.maps.load(() => { window.clearTimeout(timeout); resolve(window.kakao!.maps); });
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => { loading = null; throw error; });
  return loading;
}
