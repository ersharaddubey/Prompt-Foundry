import React, { useEffect, useState } from 'react';
import { CrossIndieBanner } from '@crossindie/react-native';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { adFreeMsLeft } from '../utils/adFree';

// Naye Appylar SDK (com.appylar:appylar-sdk) ka native banner abhi juda nahi hai.
// Judne par yahan component dena hai; tab tak CrossIndie hi chalega.
const AppylarBanner = null;

const FALLBACK = { provider: 'crossindie', appylarKey: '' };
let cache = null;
let cachedAt = 0;

// Admin ki setting, 5 minute cache. Error aaye to CrossIndie.
function loadConfig() {
  if (!cache || Date.now() - cachedAt > 300000) {
    cachedAt = Date.now();
    cache = api.get('/ad-config').then((r) => r.data).catch(() => FALLBACK);
  }
  return cache;
}

export default function AdBanner(props) {
  const { user } = useAuth();
  const [, tick] = useState(0);
  const [config, setConfig] = useState(FALLBACK);
  const left = adFreeMsLeft(user);
  // Bring the banner back when the ad-free time runs out.
  useEffect(() => {
    if (!left) return undefined;
    const t = setTimeout(() => tick((n) => n + 1), Math.min(left, 3600000) + 500);
    return () => clearTimeout(t);
  });
  useEffect(() => {
    let alive = true;
    loadConfig().then((c) => alive && setConfig(c));
    return () => { alive = false; };
  }, [props.visible]);

  if (left) return null;
  if (config.provider === 'appylar' && config.appylarKey && AppylarBanner) {
    return <AppylarBanner appKey={config.appylarKey} visible={props.visible} />;
  }
  return <CrossIndieBanner {...props} />;
}
