export const TARGET_LOCATION_ACCURACY = 50;
const REFINEMENT_TIME_MS = 4000;

export function readAccuratePosition(geolocation: Geolocation, onPosition: PositionCallback, onError: PositionErrorCallback) {
  let best: GeolocationPosition | undefined;
  let refineTimer: number | undefined;
  let active = true;

  function stop() {
    if (!active) return;
    active = false;
    geolocation.clearWatch(watchId);
    window.clearTimeout(refineTimer);
  }

  function acceptBest() {
    if (!active || !best) return;
    stop();
    onPosition(best);
  }

  const watchId = geolocation.watchPosition((position) => {
    if (!active) return;
    if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
    if (best.coords.accuracy <= TARGET_LOCATION_ACCURACY) acceptBest();
    else refineTimer ??= window.setTimeout(acceptBest, REFINEMENT_TIME_MS);
  }, (error) => {
    if (!active) return;
    if (best && error.code !== error.PERMISSION_DENIED) {
      acceptBest();
      return;
    }
    stop();
    onError(error);
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });

  return stop;
}
