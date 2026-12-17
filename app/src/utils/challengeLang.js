import { useCallback, useState } from 'react';
import { getCached, setCached } from './cache';

// Sirf Blue Tick Challenge ki language. App baaki poora English me hai.
export const CHALLENGE_LANGUAGES = [
  { code: 'hg', label: 'Hinglish' },
  { code: 'en', label: 'English' },
];

export function useChallengeLang() {
  const [saved, setSaved] = useState(() => getCached('challengeLang') || null);
  const reload = useCallback(() => setSaved(getCached('challengeLang') || null), []);
  const choose = useCallback((code) => { setCached('challengeLang', code); setSaved(code); }, []);
  return { lang: saved || 'hg', chosen: !!saved, choose, reload };
}
