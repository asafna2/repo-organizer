// Try-out 2026-11-12: a repository saved from the popup may reach an open dashboard tab a moment
// after its route does (the route moves the tab at once; the other page's write arrives through
// liveQuery). Until then the route waits, so "not in your library" never flashes for a repository
// that was just saved. True for `ms` after each new `key`; false without a key.
import { useEffect, useState } from 'react';

export function useGrace(key: string | null, ms: number): boolean {
  const [ended, setEnded] = useState<string | null>(null);
  useEffect(() => {
    if (key === null) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setEnded(key);
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  }, [key, ms]);
  return key !== null && ended !== key;
}
