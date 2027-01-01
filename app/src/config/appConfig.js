import * as SecureStore from 'expo-secure-store';
import api from '../api/client';
import defaultConfig from './defaultConfig.json';

const CACHE_KEY = 'prompt-foundry:app-config:v1';
let current = defaultConfig;
const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener(current));
export function subscribeAppConfig(listener) { listeners.add(listener); return () => listeners.delete(listener); }

export function getAppConfig() {
  return current;
}

export async function loadAppConfig() {
  try {
    const cached = await SecureStore.getItemAsync(CACHE_KEY);
    if (cached) { current = mergeConfig(defaultConfig, JSON.parse(cached)); notify(); }
  } catch (_) {}
  try {
    const { data } = await api.get('/app-config');
    if (data?.config && Number(data.config.version || 0) >= Number(current.version || 0)) {
      current = mergeConfig(defaultConfig, data.config);
      await SecureStore.setItemAsync(CACHE_KEY, JSON.stringify(current));
      notify();
    }
  } catch (_) {
    // Offline startup always keeps the bundled, validated default config.
  }
  return current;
}

const mergeObject = (base, incoming) => {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return incoming === undefined ? base : incoming;
  const result = { ...(base && typeof base === 'object' && !Array.isArray(base) ? base : {}) };
  for (const [key, value] of Object.entries(incoming)) {
    result[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? mergeObject(result[key], value)
      : value;
  }
  return result;
};

export function mergeConfig(base, incoming) {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return base;
  return mergeObject(base, incoming);
}
