import React, { useState, useEffect, useCallback } from 'react';
import { Platform, StyleSheet, AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { BlurView } from 'expo-blur';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ThemeBackdrop from '../../src/components/ThemeBackdrop';
import { COLORS } from '../../src/constants/config';
import api from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';

const ICONS = {
  index: 'grid-outline',
  generate: 'sparkles-outline',
  notifications: 'notifications-outline',
  profile: 'person-outline',
};

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, Platform.OS === 'android' ? 16 : 8);
  const { user } = useAuth();
  const [unread, setUnread] = useState(0);

  const refreshUnread = useCallback(async () => {
    if (!user) { setUnread(0); return; }
    try {
      const { data } = await api.get('/user/notifications/unread-count');
      setUnread(data?.unread || 0);
    } catch (e) {}
  }, [user]);

  useEffect(() => {
    refreshUnread();
    const sub = Notifications.addNotificationReceivedListener(() => refreshUnread());
    const app = AppState.addEventListener('change', (st) => { if (st === 'active') refreshUnread(); });
    const timer = setInterval(refreshUnread, 60000);
    return () => { sub.remove(); app.remove(); clearInterval(timer); };
  }, [refreshUnread]);

  return (
    <Tabs
      screenLayout={({ children }) => <ThemeBackdrop>{children}</ThemeBackdrop>}
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: COLORS.bg },
        tabBarBackground: () => (
          <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} />
        ),
        tabBarStyle: {
          backgroundColor: COLORS.card,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          height: 56 + bottom,
          paddingBottom: bottom,
          paddingTop: 6,
          elevation: 0,
          zIndex: 100,
        },
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ color, size }) => (
          <Ionicons name={ICONS[route.name] || 'ellipse'} size={size} color={color} />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Explore' }} />
      <Tabs.Screen name="generate" options={{ title: 'Generate' }} />
      <Tabs.Screen
        name="notifications"
        options={{ title: 'Notifications', tabBarBadge: unread > 0 ? (unread > 99 ? '99+' : unread) : undefined }}
        listeners={{ tabPress: () => setUnread(0) }}
      />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
