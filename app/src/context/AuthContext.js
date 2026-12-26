import React, { createContext, useContext, useState, useEffect } from 'react';
import * as SecureStore from 'expo-secure-store';
import api, { setUnauthorizedHandler } from '../api/client';
import { Alert, AppState } from 'react-native';
import { installReferralCode, markInstallUsed } from '../utils/referral';
import { clearUserCache } from '../utils/cache';
import { BUSINESS_GAME_API_URL } from '../constants/businessGame';

// Wake the game server as soon as the app opens.
fetch(`${BUSINESS_GAME_API_URL}/health`).catch(() => {});
import { unregisterPush } from '../utils/pushNotifications';

const AuthContext = createContext(null);


export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const raw = await SecureStore.getItemAsync('user');
        if (raw) {
          const restored = JSON.parse(raw);
          setUser(restored);
          await markInstallUsed();
          if (restored?._id) {
            SecureStore.deleteItemAsync(`pf_moodboards_${restored._id}`).catch(() => {});
            SecureStore.deleteItemAsync(`pf_collections_${restored._id}`).catch(() => {});
          }
        }
      } catch (e) {
        console.log('Session restore failed:', e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    let ending = false;
    setUnauthorizedHandler(async () => {
      if (ending) return;
      ending = true;
      await SecureStore.deleteItemAsync('token');
      await SecureStore.deleteItemAsync('user');
      setUser(null);
      clearUserCache();
      Alert.alert('Session expired', 'Please log in again.');
      ending = false;
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Referral rewards arrive while the app is closed or in the background.
  useEffect(() => {
    if (!user?._id) return undefined;
    const refresh = () =>
      api.get('/auth/me')
        .then(({ data }) => updateUser({ credits: data.credits, adFreeUntil: data.adFreeUntil }))
        .catch(() => {});
    refresh();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [user?._id]);

  const saveUser = async (data) => {
    setUser(data);
    await markInstallUsed();
    await SecureStore.setItemAsync('user', JSON.stringify(data));
    if (data?.token) await SecureStore.setItemAsync('token', data.token);
  };

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    await saveUser(data);
    return data;
  };

  const register = async (name, email, password) => {
    const referralCode = await installReferralCode();
    const { data } = await api.post('/auth/register', { name, email, password, referralCode });
    await saveUser(data);
    return data;
  };

  const logout = async () => {
    await unregisterPush();
    setUser(null);
    clearUserCache();
    await SecureStore.deleteItemAsync('user');
    await SecureStore.deleteItemAsync('token');
  };

  const updateUser = async (partial) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...(prev || {}), ...partial };
      SecureStore.setItemAsync('user', JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const deleteAccount = async () => {
    // Best effort: the main server also removes game data and retries if this fails.
    const token = await SecureStore.getItemAsync('token');
    await fetch(`${BUSINESS_GAME_API_URL}/auth/app-account`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
    await api.delete('/auth/account');
    setUser(null);
    clearUserCache();
    await SecureStore.deleteItemAsync('user');
    await SecureStore.deleteItemAsync('token');
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser, deleteAccount, isLoggedIn: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
