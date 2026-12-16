import { useCallback, useEffect, useState } from 'react';

/** Normalise the current location to a bare path (no trailing slash). */
function readPath() {
  if (typeof window === 'undefined') return '/';
  const raw = window.location.pathname || '/';
  const trimmed = raw.replace(/\/+$/, '');
  return trimmed || '/';
}

/**
 * Minimal History-API router. Returns the current path and a `navigate`
 * helper. Every navigation goes through `pushState`/`replaceState`, so moving
 * between pages never triggers a full reload, and the browser back/forward
 * buttons still page through history.
 */
export function useRoute() {
  const [path, setPath] = useState(readPath);

  useEffect(() => {
    const onPop = () => setPath(readPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to, { replace = false } = {}) => {
    const next = to.replace(/\/+$/, '') || '/';
    if (next !== readPath()) {
      if (replace) window.history.replaceState(null, '', next);
      else window.history.pushState(null, '', next);
    }
    setPath(next);
    window.scrollTo(0, 0);
  }, []);

  return [path, navigate];
}
