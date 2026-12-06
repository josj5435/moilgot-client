import { useEffect, useState } from 'react';
import { api } from './client';
import type { Coordinates } from './client';

type TransitRoute = { distanceMeters: number; durationSeconds: number };
export type TransitResult = TransitRoute | null | 'unavailable';
type CachedRoute = { result: TransitResult; expiresAt: number };

export function useTransitRoute(roomId: string, candidateId: string | undefined, origin: Coordinates | null, open: boolean) {
  const [cache, setCache] = useState<{ origin: Coordinates; routes: Map<string, CachedRoute> }>();
  const entry = candidateId && cache && cache.origin === origin ? cache.routes.get(candidateId) : undefined;
  const expiresAt = entry?.expiresAt ?? 0;

  useEffect(() => {
    if (!open || !candidateId || !origin || expiresAt > Date.now()) return;
    const controller = new AbortController();

    const remember = (result: TransitResult) => {
      if (controller.signal.aborted) return;
      setCache((previous) => {
        const routes = new Map(previous && previous.origin === origin ? previous.routes : undefined);
        routes.set(candidateId, { result, expiresAt: Date.now() + (result === 'unavailable' ? 15000 : 120000) });
        return { origin, routes };
      });
    };

    const timer = window.setTimeout(() => {
      void api<{ route: TransitRoute | null }>(`/rooms/${roomId}/candidates/${candidateId}/transit`, {
        method: 'POST', body: origin, signal: controller.signal,
      }).then(({ route }) => remember(route)).catch(() => remember('unavailable'));
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [roomId, candidateId, origin, open, expiresAt]);

  return entry?.result;
}

export function formatTransitRoute(route: TransitRoute) {
  if (!route.distanceMeters) return '현재 위치와 같아요';
  const distance = route.distanceMeters < 1000
    ? `${route.distanceMeters.toLocaleString('ko-KR')} m`
    : `${(route.distanceMeters / 1000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })} km`;
  return `약 ${distance} · ${Math.ceil(route.durationSeconds / 60)}분`;
}
