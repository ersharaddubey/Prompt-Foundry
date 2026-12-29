import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { API_URL, GAME_API_URL } from '../constants/config';

const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
});

// Public lists bina token ke jaati hain, taaki Vercel CDN se turant mil sakein.
const PUBLIC_GETS = ['/prompts', '/categories'];

const GAME_PATHS = /^\/(blue-tick|hidden-side)(\/|$)/;
// The Stream keys are set on the main API only, so the call token is not requested from the game server.
const MAIN_ONLY = ['/blue-tick/team/call-token'];

api.interceptors.request.use(async (config) => {
  if (GAME_API_URL && GAME_PATHS.test(config.url || '') && !MAIN_ONLY.includes(config.url)) config.baseURL = GAME_API_URL;
  if (config.method === 'get' && PUBLIC_GETS.includes(config.url)) return config;
  try {
    const token = await SecureStore.getItemAsync('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (e) {}
  return config;
});

let onUnauthorized = null;
export const setUnauthorizedHandler = (handler) => { onUnauthorized = handler; };

// An expired or invalid token ends the session instead of leaving a half logged-in app.
// Retry a read once when the network drops for a moment.
api.interceptors.response.use(undefined, async (error) => {
  const { config, response } = error;
  if (!response && config?.method === 'get' && !config.retried) {
    config.retried = true;
    await new Promise((r) => setTimeout(r, 1500));
    return api(config);
  }
  return Promise.reject(error);
});

api.interceptors.response.use(undefined, async (error) => {
  const sent = error.config?.headers?.Authorization;
  const isSignIn = /\/auth\/(login|register)$/.test(error.config?.url || '');
  if (error.response?.status === 401 && sent && !isSignIn) {
    const token = await SecureStore.getItemAsync('token').catch(() => null);
    // Ignore late replies from an older session.
    if (token && sent === `Bearer ${token}`) await onUnauthorized?.();
  }
  return Promise.reject(error);
});

// Network/server ki technical gadbad user ko nahi dikhani. 4xx ke messages (galat password wagairah) waise hi rehte hain.
const FRIENDLY = 'Abhi nahi ho paya. Thodi der me dobara try karein.';
api.interceptors.response.use(undefined, (error) => {
  const status = error.response?.status;
  if (!status || status >= 500) {
    error.message = FRIENDLY;
    if (error.response) error.response.data = { message: FRIENDLY };
  }
  return Promise.reject(error);
});

export default api;
