import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from '../constants/config';

const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
});

api.interceptors.request.use(async (config) => {
  let token = null;
  try {
    token = await SecureStore.getItemAsync('token');
  } catch (error) {
    console.warn('[Prompt Foundry] Secure token could not be read:', error?.message || error);
  }
  config.headers = config.headers || {};
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;
