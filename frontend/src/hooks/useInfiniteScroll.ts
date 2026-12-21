import { useCallback, useEffect, useRef } from 'react';

/**
 * Appelle `onReach` quand l'élément sentinelle approche du bas de l'écran.
 * Retourne une ref à poser sur cet élément.
 */
export function useInfiniteScroll(onReach: () => void, enabled: boolean, rootMargin = '800px 0px') {
  const callback = useRef(onReach);
  const observer = useRef<IntersectionObserver | null>(null);
  const node = useRef<Element | null>(null);

  useEffect(() => {
    callback.current = onReach;
  }, [onReach]);

  const connect = useCallback(() => {
    observer.current?.disconnect();
    observer.current = null;
    if (!enabled || !node.current || typeof IntersectionObserver === 'undefined') return;
    observer.current = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) callback.current();
    }, { rootMargin });
    observer.current.observe(node.current);
  }, [enabled, rootMargin]);

  useEffect(() => {
    connect();
    return () => observer.current?.disconnect();
  }, [connect]);

  return useCallback((element: Element | null) => {
    node.current = element;
    connect();
  }, [connect]);
}
