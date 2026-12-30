import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { AdTogether, AdTogetherBanner } from '@adtogether/react-native-sdk';
import { CrossIndieBanner } from '@crossindie/react-native';
import mobileAds, { AdsConsent, BannerAd, BannerAdSize, TestIds } from 'react-native-google-mobile-ads';
import api from '../api/client';
import { AD_UNITS } from '../constants/adUnits';
import { useAuth } from '../context/AuthContext';
import { adFreeMsLeft } from '../utils/adFree';
import NativeAdCard from './NativeAdCard';

const FALLBACK = { provider: 'crossindie' };
// In pages par ad tabhi jab admin khud network chune.
const OFF_BY_DEFAULT = ['login', 'forgot', 'call'];
let cache = null;
let cachedAt = 0;
let admobStart = null;

// Pehle consent (jahan law maangta hai), phir SDK start. true = ad maang sakte hain.
export function startAdMob() {
  if (!admobStart) {
    admobStart = (async () => {
      // Consent form fail ho to bhi pichhli baar ka consent chalega.
      await AdsConsent.gatherConsent().catch(() => {});
      const { canRequestAds } = await AdsConsent.getConsentInfo();
      if (!canRequestAds) return false;
      await mobileAds().initialize();
      return true;
    })().catch(() => { admobStart = null; return false; });
  }
  return admobStart;
}

// Admin ki setting, 5 minute cache. Error aaye to CrossIndie.
export function loadConfig() {
  if (!cache || Date.now() - cachedAt > 300000) {
    cachedAt = Date.now();
    cache = api.get('/ad-config').then((r) => {
      const c = r.data;
      const used = [c.provider, ...Object.values(c.placements || {})];
      if (used.includes('adtogether') && c.adtogetherAppId) {
        AdTogether.initialize({ appId: c.adtogetherAppId, bundleId: 'com.promptfoundry.app', allowSelfAds: false });
      }
      return c;
    }).catch(() => FALLBACK);
  }
  return cache;
}

// placement: admin panel wali jagah. admob={false}: jahan AdMob ka size fit nahi hota.
// wrapStyle sirf tab lagta hai jab ad dikhana ho, taaki band page par khali jagah na bache.
export default function AdBanner({ placement, admob = true, wrapStyle, ...props }) {
  const { user } = useAuth();
  const [, tick] = useState(0);
  const [config, setConfig] = useState(null);
  const [admobReady, setAdmobReady] = useState(null);
  const [failed, setFailed] = useState(null);
  const left = adFreeMsLeft(user);
  const provider = config ? config.placements?.[placement] || (OFF_BY_DEFAULT.includes(placement) ? 'off' : config.provider) : 'off';
  const wrap = (ad) => (wrapStyle ? <View style={wrapStyle}>{ad}</View> : ad);

  const native = admob && !!config?.nativePlaces?.includes(placement);
  const [noNative, setNoNative] = useState(false);

  useEffect(() => { if (!left) return undefined; const t = setTimeout(() => tick((n) => n + 1), Math.min(left, 3600000) + 500); return () => clearTimeout(t); });
  useEffect(() => { let alive = true; loadConfig().then((c) => alive && setConfig(c)); return () => { alive = false; }; }, [props.visible]);
  useEffect(() => {
    if (provider === 'off' || (provider !== 'admob' && !native) || !admob || left) return undefined;
    let alive = true;
    startAdMob().then((ok) => alive && setAdmobReady(ok));
    return () => { alive = false; };
  }, [provider, admob, native, !!left]);

  // AdTogether SDK is callback ko dependency maanta hai, isliye stable rakhna zaroori hai.
  const onNoAd = useCallback(() => setFailed(provider), [provider]);

  if (left || provider === 'off') return null;

  if (native && !noNative && admobReady !== false) {
    if (props.visible === false || !admobReady) return null;
    const unitId = __DEV__ || config.admobTest ? TestIds.NATIVE : AD_UNITS.native;
    return wrap(<NativeAdCard unitId={unitId} onNoAd={() => setNoNative(true)} />);
  }

  if (provider === 'admob' && admob && failed !== 'admob' && admobReady !== false) {
    const own = (placement === 'game' && config.admobGameBannerId) || config.admobBannerId || AD_UNITS.banner;
    const unitId = __DEV__ || config.admobTest ? TestIds.BANNER : own;
    if (unitId) {
      if (props.visible === false || !admobReady) return null;
      return wrap(
        <View style={{ alignItems: 'center' }}>
          <BannerAd
            unitId={unitId}
            size={props.format === 'mobile' ? BannerAdSize.BANNER : BannerAdSize.MEDIUM_RECTANGLE}
            onAdFailedToLoad={onNoAd}
          />
        </View>,
      );
    }
  }

  // Patla 'mobile' slot (320x50) AdTogether ke card me fit nahi hota, wahan CrossIndie hi.
  if (provider === 'adtogether' && config.adtogetherAppId && props.format !== 'mobile' && failed !== 'adtogether') {
    if (props.visible === false) return null;
    return wrap(
      <View style={{ width: '100%', maxWidth: 320, alignSelf: 'center' }}>
        <AdTogetherBanner theme="dark" showCloseButton={props.closeable !== false} onAdFailedToLoad={onNoAd} />
      </View>,
    );
  }
  return wrap(<CrossIndieBanner {...props} />);
}
