// App open aur interstitial. Sirf tab jab admin me Default network = AdMob ho.
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { usePathname } from 'expo-router';
import { AdEventType, AppOpenAd, InterstitialAd, TestIds } from 'react-native-google-mobile-ads';
import { loadConfig, startAdMob } from '../components/AdBanner';
import { AD_UNITS } from '../constants/adUnits';
import { isAdFree } from './adFree';

const MIN_GAP = 3 * 60 * 1000;      // do full-screen ads ke beech
const MIN_AWAY = 30 * 1000;         // itni der bahar rahne par hi app open ad
const EVERY = 4;                    // har 4th prompt detail band karne par interstitial
const EXPIRY = 4 * 60 * 60 * 1000;  // purana ad nahi dikhana
const NO_ADS = ['/business-game', '/squad-call', '/login', '/forgot-password'];

const KINDS = {
  appOpen: [AppOpenAd, TestIds.APP_OPEN],
  interstitial: [InterstitialAd, TestIds.INTERSTITIAL],
};
const slots = {};
let lastShown = 0;

async function allowed() {
  const config = await loadConfig();
  if (config.provider !== 'admob' || (await isAdFree())) return null;
  return (await startAdMob()) ? config : null;
}

async function preload(kind) {
  const config = await allowed();
  const old = slots[kind];
  if (!config || (old && Date.now() - old.at < EXPIRY)) return;
  const [Ad, testId] = KINDS[kind];
  const ad = Ad.createForAdRequest(__DEV__ || config.admobTest ? testId : AD_UNITS[kind]);
  const slot = { ad, at: Date.now() };
  slots[kind] = slot;
  const drop = () => { if (slots[kind] === slot) delete slots[kind]; };
  ad.addAdEventListener(AdEventType.ERROR, drop);
  ad.addAdEventListener(AdEventType.CLOSED, () => { drop(); preload(kind).catch(() => {}); });
  ad.load();
}

async function show(kind) {
  const slot = slots[kind];
  if (!(await allowed()) || Date.now() - lastShown < MIN_GAP) return;
  if (!slot?.ad.loaded || Date.now() - slot.at >= EXPIRY) { await preload(kind); return; }
  lastShown = Date.now();
  await slot.ad.show();
}

export function useFullScreenAds() {
  const path = usePathname();
  const current = useRef(path);
  const closed = useRef(0);

  useEffect(() => {
    const prev = current.current;
    current.current = path;
    preload('interstitial').catch(() => {});
    if (prev.startsWith('/detail/') && !path.startsWith('/detail/') && !NO_ADS.includes(path)) {
      closed.current += 1;
      if (closed.current % EVERY === 0) show('interstitial').catch(() => {});
    }
  }, [path]);

  useEffect(() => {
    let leftAt = 0;
    preload('appOpen').catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt = Date.now();
      if (state !== 'active' || !leftAt) return;
      const away = Date.now() - leftAt;
      leftAt = 0;
      if (away >= MIN_AWAY && !NO_ADS.includes(current.current)) show('appOpen').catch(() => {});
    });
    return () => sub.remove();
  }, []);
}
