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
import { getAppConfig, subscribeAppConfig } from '../../src/config/appConfig';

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
  const [appConfig, setAppConfig] = useState(getAppConfig());
  useEffect(() => subscribeAppConfig(setAppConfig), []);
  const tabConfig = [...(appConfig.navigation?.tabs || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  const visibleTabs = new Set(tabConfig.filter((item) => item.visible !== false && appConfig.features?.[{ index: 'explore', generate: 'generation' }[item.id] || item.id] !== false).map((item) => item.id));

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
          backgroundColor: appConfig.theme?.cardSurface || COLORS.card,
          borderTopColor: appConfig.theme?.border || COLORS.border,
          borderTopWidth: 1,
          height: 56 + bottom,
          paddingBottom: bottom,
          paddingTop: 6,
          elevation: 0,
          zIndex: 100,
        },
        tabBarActiveTintColor: appConfig.theme?.primary || COLORS.primary,
        tabBarInactiveTintColor: appConfig.theme?.muted || COLORS.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ color, size }) => (
          <Ionicons name={ICONS[route.name] || 'ellipse'} size={size} color={color} />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: tabConfig.find((x) => x.id === 'index')?.label || 'Explore', href: visibleTabs.has('index') ? undefined : null }} />
      <Tabs.Screen name="generate" options={{ title: tabConfig.find((x) => x.id === 'generate')?.label || 'Generate', href: visibleTabs.has('generate') ? undefined : null }} />
      <Tabs.Screen
        name="notifications"
        options={{ title: tabConfig.find((x) => x.id === 'notifications')?.label || 'Notifications', href: visibleTabs.has('notifications') ? undefined : null, tabBarBadge: unread > 0 ? (unread > 99 ? '99+' : unread) : undefined }}
        listeners={{ tabPress: () => setUnread(0) }}
      />
      <Tabs.Screen name="profile" options={{ title: tabConfig.find((x) => x.id === 'profile')?.label || 'Profile', href: visibleTabs.has('profile') ? undefined : null }} />
    </Tabs>
  );
}
