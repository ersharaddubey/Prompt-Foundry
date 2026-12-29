import { useCallback, useSyncExternalStore } from 'react';
import { getCached, setCached } from './cache';

// Sirf Blue Tick Challenge ki language. App baaki poora English me hai.
export const CHALLENGE_LANGUAGES = [
  { code: 'hg', label: 'Hinglish' },
  { code: 'en', label: 'English' },
];

// Ek hi shared store: kisi bhi screen se badlo, saari khuli screens turant update hoti hain.
const listeners = new Set();
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const read = () => getCached('challengeLang') || null;
const choose = (code) => {
  setCached('challengeLang', code);
  listeners.forEach((listener) => listener());
};

export function useChallengeLang() {
  const saved = useSyncExternalStore(subscribe, read, read);
  // Screens abhi bhi reload() call karti hain; store khud update hota hai.
  const reload = useCallback(() => {}, []);
  return { lang: saved || 'hg', chosen: !!saved, choose, reload };
}
