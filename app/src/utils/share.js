import { Linking, Share } from 'react-native';
import api from '../api/client';
import { SHORT_BASE } from '../constants/config';
import { PLAY_URL } from './referral';

// Every Share button in the app goes through shareText(), so links are shortened in one place.
const cache = new Map();
const URL_RE = /https:\/\/[^\s]+/g;

const alreadyShort = (url) => url.startsWith(`${SHORT_BASE}/`) || url.startsWith(PLAY_URL);

// Long image link -> short link. If anything fails, the original link is shared, so Share never breaks.
export async function shortenUrl(url) {
  if (!url || alreadyShort(url)) return url;
  if (cache.has(url)) return cache.get(url);
  try {
    const { data } = await api.post('/s', { url }, { timeout: 6000 });
    if (data?.link) {
      cache.set(url, data.link);
      return data.link;
    }
  } catch (_) {}
  return url;
}

export async function shortenLinksIn(text) {
  const message = String(text || '');
  const urls = [...new Set(message.match(URL_RE) || [])];
  let out = message;
  for (const url of urls) {
    const short = await shortenUrl(url);
    if (short !== url) out = out.split(url).join(short);
  }
  return out;
}

// platform: 'whatsapp' opens WhatsApp directly (falls back to the normal share sheet).
export async function shareText(message, { platform } = {}) {
  const text = await shortenLinksIn(message);
  if (platform === 'whatsapp') {
    const url = `whatsapp://send?text=${encodeURIComponent(text)}`;
    if (await Linking.canOpenURL(url).catch(() => false)) {
      await Linking.openURL(url);
      return;
    }
  }
  await Share.share({ message: text });
}
