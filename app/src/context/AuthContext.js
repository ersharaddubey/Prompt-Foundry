import React, { createContext, useContext, useState, useEffect } from 'react';
import * as SecureStore from 'expo-secure-store';
import api, { setUnauthorizedHandler } from '../api/client';
import { Alert } from 'react-native';
import { registerForPushNotificationsAsync } from '../utils/push';

const AuthContext = createContext(null);

async function syncPushToken() {
  try {
    const pushToken = await registerForPushNotificationsAsync();
    if (pushToken) {
      await SecureStore.setItemAsync('pushToken', pushToken);
      await api.post('/notifications/register-token', { token: pushToken });
    }
  } catch (e) {
    console.log('Push token sync failed:', e.message);
  }
}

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
          // Removed features (Moodboard / Collections): free their old on-device data.
          if (restored?._id) {
            SecureStore.deleteItemAsync(`pf_moodboards_${restored._id}`).catch(() => {});
            SecureStore.deleteItemAsync(`pf_collections_${restored._id}`).catch(() => {});
          }
          syncPushToken();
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
      Alert.alert('Session expired', 'Please log in again.');
      ending = false;
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const saveUser = async (data) => {
    setUser(data);
    await SecureStore.setItemAsync('user', JSON.stringify(data));
    if (data?.token) await SecureStore.setItemAsync('token', data.token);
    syncPushToken();
  };

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    await saveUser(data);
    return data;
  };

  const register = async (name, email, password) => {
    const { data } = await api.post('/auth/register', { name, email, password });
    await saveUser(data);
    return data;
  };

  const logout = async () => {
    try {
      const pushToken = await SecureStore.getItemAsync('pushToken');
      if (pushToken) await api.post('/notifications/unregister-token', { token: pushToken });
    } catch (e) {}
    setUser(null);
    await SecureStore.deleteItemAsync('user');
    await SecureStore.deleteItemAsync('token');
    await SecureStore.deleteItemAsync('pushToken');
  };

  const updateUser = async (partial) => {
    setUser((prev) => {
      const next = { ...(prev || {}), ...partial };
      SecureStore.setItemAsync('user', JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const deleteAccount = async () => {
    await api.delete('/auth/account');
    setUser(null);
    await SecureStore.deleteItemAsync('user');
    await SecureStore.deleteItemAsync('token');
    await SecureStore.deleteItemAsync('pushToken');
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
