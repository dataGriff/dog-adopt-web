import { useCallback, useState } from 'react';
import { useOutletContext } from 'react-router';

export interface Coords {
  lat: number;
  lng: number;
}

export type GeolocationState = { status: 'idle' } | { status: 'locating' } | { status: 'denied'; message: string };

export type Geolocation = ReturnType<typeof useGeolocation>;

/**
 * Holds the visitor's rounded position in memory only. It must never be
 * written to the URL, which is shared and kept in browser history, or to
 * storage; the URL says only that "near me" is on. Layout owns the one
 * instance, so the position survives moving between pages and is gone on
 * reload. Pages read it with `useVisitorLocation`.
 */
export function useGeolocation() {
  const [state, setState] = useState<GeolocationState>({ status: 'idle' });
  const [coords, setCoords] = useState<Coords | null>(null);

  /** Asks the browser for the position; resolves with whether it was given. */
  const locate = useCallback((): Promise<boolean> => {
    if (!('geolocation' in navigator)) {
      setState({ status: 'denied', message: 'Your browser does not support location.' });
      return Promise.resolve(false);
    }
    setState({ status: 'locating' });
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setState({ status: 'idle' });
          setCoords({ lat: roundCoordinate(position.coords.latitude), lng: roundCoordinate(position.coords.longitude) });
          resolve(true);
        },
        (error) => {
          setState({ status: 'denied', message: error.message || 'Location was not available.' });
          resolve(false);
        },
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60 * 1000 },
      );
    });
  }, []);

  /** Locates only if the visitor has already allowed it, so it never causes a permission prompt. */
  const locateIfAllowed = useCallback(async (): Promise<void> => {
    const permission = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => undefined);
    if (permission?.state === 'granted') await locate();
  }, [locate]);

  const reset = useCallback(() => setState({ status: 'idle' }), []);

  return { state, coords, locate, locateIfAllowed, reset };
}

export function useVisitorLocation(): Geolocation {
  return useOutletContext<Geolocation>();
}

/** Two decimals is about 1 km: plenty for finding a rescue, too coarse to find a home. */
function roundCoordinate(degrees: number): number {
  return Math.round(degrees * 100) / 100;
}
