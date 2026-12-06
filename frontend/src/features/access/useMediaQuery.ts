import { useEffect, useState } from 'react';

/** Layout escolhido por JavaScript para manter uma só estrutura no DOM (sem duplicar controles). */
export function useMediaQuery(query: string): boolean {
  const supported = typeof window !== 'undefined' && !!window.matchMedia;
  const [matches, setMatches] = useState(
    () => supported && window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (!supported) return;
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    onChange();
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query, supported]);
  return matches;
}
