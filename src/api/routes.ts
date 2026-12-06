import { useEffect, useState } from 'react';
import { api } from './client';
import type { Coordinates } from './client';

type RouteEstimate = { distanceMeters: number; durationSeconds: number };
export type CandidateRoutes = Record<'transit' | 'driving' | 'walking', RouteEstimate | null | 'unavailable'>;
type CachedRoutes = { result: CandidateRoutes; expiresAt: number };
const unavailableRoutes: CandidateRoutes = { transit: 'unavailable', driving: 'unavailable', walking: 'unavailable' };

export function useCandidateRoutes(roomId: string, candidateId: string | undefined, origin: Coordinates | null, open: boolean) {
  const [cache, setCache] = useState<{ origin: Coordinates; routes: Map<string, CachedRoutes> }>();
  const entry = candidateId && cache && cache.origin === origin ? cache.routes.get(candidateId) : undefined;
  const expiresAt = entry?.expiresAt ?? 0;

  useEffect(() => {
    if (!open || !candidateId || !origin || expiresAt > Date.now()) return;
    const controller = new AbortController();

    const remember = (result: CandidateRoutes) => {
      if (controller.signal.aborted) return;
      setCache((previous) => {
        const routes = new Map(previous && previous.origin === origin ? previous.routes : undefined);
        const hasFailure = Object.values(result).includes('unavailable');
        routes.set(candidateId, { result, expiresAt: Date.now() + (hasFailure ? 15000 : 120000) });
        return { origin, routes };
      });
    };

    const timer = window.setTimeout(() => {
      void api<{ routes: CandidateRoutes }>(`/rooms/${roomId}/candidates/${candidateId}/routes`, {
        method: 'POST', body: origin, signal: controller.signal,
      }).then(({ routes = unavailableRoutes }) => remember(routes)).catch(() => remember(unavailableRoutes));
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [roomId, candidateId, origin, open, expiresAt]);

  return entry?.result;
}
