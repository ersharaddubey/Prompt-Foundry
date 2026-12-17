import { useSyncExternalStore } from 'react';
import { Alert } from 'react-native';
import { getCached, setCached } from '../utils/cache';
import STRINGS from './strings';

export const LANGUAGES = [
  { code: 'hg', label: 'Hinglish (Default)' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
];
const INDEX = { en: 0, hg: 1, hi: 2 };
const listeners = new Set();

export const getLang = () => getCached('lang') || 'hg';
export function setLang(code) {
  setCached('lang', code);
  listeners.forEach((l) => l());
}
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const useLang = () => useSyncExternalStore(subscribe, getLang);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patterns = Object.keys(STRINGS)
  .filter((key) => key.includes('{}'))
  .map((key) => [new RegExp(`^${key.split('{}').map(escape).join('(.*?)')}$`), key]);

// Source string -> current language. Jo string table me nahi, wo waisi hi rehti hai.
export function tr(value, lang = getLang()) {
  if (typeof value !== 'string') return value;
  const [, lead, core, tail] = value.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const pick = (key) => STRINGS[key][INDEX[lang]] || key;
  if (STRINGS[core]) return lead + pick(core) + tail;
  for (const [regex, key] of patterns) {
    const found = core.match(regex);
    if (!found) continue;
    let i = 1;
    return lead + pick(key).replace(/\{\}/g, () => tr(found[i++], lang)) + tail;
  }
  return value;
}

const alert = Alert.alert.bind(Alert);
Alert.alert = (title, message, buttons, options) =>
  alert(tr(title), tr(message), buttons?.map((b) => ({ ...b, text: tr(b.text) })), options);
