import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from '../constants/config';

const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
});

// Public lists bina token ke jaati hain, taaki Vercel CDN se turant mil sakein.
const PUBLIC_GETS = ['/prompts', '/categories'];

api.interceptors.request.use(async (config) => {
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

export default api;
