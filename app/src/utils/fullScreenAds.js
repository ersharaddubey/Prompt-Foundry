// App open aur interstitial. Kahan chalega, admin panel tay karta hai.
import { useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import { usePathname } from 'expo-router';
import { AdEventType, AppOpenAd, InterstitialAd, TestIds } from 'react-native-google-mobile-ads';
import { loadConfig, startAdMob } from '../components/AdBanner';
import { AD_UNITS } from '../constants/adUnits';
import { isAdFree } from './adFree';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { watchForReward } from './rewardedAds';

const MIN_GAP = 3 * 60 * 1000;      // do full-screen ads ke beech
const MIN_AWAY = 30 * 1000;         // itni der bahar rahne par hi app open ad
const EVERY = 4;                    // chuni hui screens se har 4th baar bahar aane par
const EXPIRY = 4 * 60 * 60 * 1000;  // purana ad nahi dikhana
const NO_ADS = ['/business-game', '/squad-call', '/login', '/forgot-password'];

const KINDS = {
  appOpen: [AppOpenAd, TestIds.APP_OPEN],
  interstitial: [InterstitialAd, TestIds.INTERSTITIAL],
};
const slots = {};
let lastShown = 0;

// Route -> admin panel wali jagah.
const PLACE_OF = {
  detail: 'detail', favorites: 'favorites', community: 'community', gallery: 'gallery', follow: 'follow',
  'generation-history': 'history', 'image-editor': 'editor', themes: 'themes', 'hidden-side': 'hidden',
  stories: 'stories', 'profile-tools': 'profiletools', 'team-hub': 'team', help: 'help', about: 'about',
};
const placeOf = (path) => PLACE_OF[path.split('/')[1]];
const enabled = (config, kind) => (kind === 'appOpen' ? config.appOpen : config.interstitialPlaces?.length > 0);

async function allowed(kind) {
  const config = await loadConfig();
  if (!enabled(config, kind) || (await isAdFree())) return null;
  return (await startAdMob()) ? config : null;
}

async function preload(kind) {
  const config = await allowed(kind);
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
  if (!(await allowed(kind)) || Date.now() - lastShown < MIN_GAP) return;
  if (!slot?.ad.loaded || Date.now() - slot.at >= EXPIRY) { await preload(kind); return; }
  lastShown = Date.now();
  await slot.ad.show();
}

// Interstitial ki jagah: pehle poochho, mana karne ka option zaroori hai. false = offer nahi kiya.
async function offerReward(user, updateUser) {
  const config = await allowed('interstitial');
  if (!config?.rewardedInterstitial || !user?._id || Date.now() - lastShown < MIN_GAP) return false;
  const { data } = await api.get('/rewards');
  if ((data.used?.interstitial || 0) >= data.limits.interstitial) return false;
  lastShown = Date.now();
  Alert.alert('1 ghanta ad-free', 'Ek chhota ad dekho aur reward pao.', [
    { text: 'Nahi', style: 'cancel' },
    {
      text: 'Ad dekho',
      onPress: () => watchForReward('interstitial', user._id, 'rewardedInterstitial')
        .then((d) => d && updateUser({ adFreeUntil: d.adFreeUntil }))
        .catch((e) => Alert.alert('Reward', e.response?.data?.message || e.message)),
    },
  ]);
  return true;
}

export function useFullScreenAds() {
  const { user, updateUser } = useAuth();
  const path = usePathname();
  const current = useRef(path);
  const closed = useRef(0);

  useEffect(() => {
    const prev = current.current;
    current.current = path;
    preload('interstitial').catch(() => {});
    const left = placeOf(prev);
    if (!left || left === placeOf(path) || NO_ADS.includes(path)) return;
    loadConfig().then((config) => {
      if (!config.interstitialPlaces?.includes(left)) return;
      closed.current += 1;
      if (closed.current % EVERY !== 0) return;
      offerReward(user, updateUser).catch(() => false).then((offered) => offered || show('interstitial').catch(() => {}));
    });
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
