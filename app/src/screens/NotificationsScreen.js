import { themed } from '../utils/themed';
import React, { useState, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, TouchableOpacity, RefreshControl } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api from '../api/client';
import { useReconnect } from '../utils/network';
import { getCached, setCached, userKey } from '../utils/cache';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { routeForScreen } from '../utils/pushNotifications';
import AdSlot from '../components/AdSlot';

function timeAgo(date) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [items, setItems] = useState(() => getCached(userKey(user?._id, 'notifications')) || []);
  const [loading, setLoading] = useState(() => !getCached(userKey(user?._id, 'notifications')));
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) { setItems([]); setLoading(false); return; }
    try {
      const { data } = await api.get('/user/notifications');
      const next = Array.isArray(data?.items) ? data.items : [];
      setItems(next);
      setCached(userKey(user._id, 'notifications'), next);
      // List dikhane ke baad sab read mark kar do (badge hat jayega).
      if (data?.unread > 0) api.post('/user/notifications/read-all').catch(() => {});
    } catch (e) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useReconnect(load);

  const clearAll = async () => {
    setItems([]);
    setCached(userKey(user._id, 'notifications'), []);
    api.delete('/user/notifications').catch(() => {});
  };

  const bottomPad = 70 + Math.max(insets.bottom, 10);

  if (!user) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 40, alignItems: 'center' }]}>
        <Ionicons name="notifications-outline" size={56} color={COLORS.muted} />
        <Text style={styles.emptyTitle}>Login to see notifications</Text>
        <TouchableOpacity style={styles.btn} onPress={() => router.push('/login')}>
          <Text style={styles.btnText}>Log In</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Text style={styles.header}>Notifications</Text>
        {items.length > 0 && (
          <TouchableOpacity onPress={clearAll} hitSlop={10}>
            <Text style={styles.clear}>Clear all</Text>
          </TouchableOpacity>
        )}
      </View>
      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          ListFooterComponent={<AdSlot placement="notifications" />}
          data={items}
          keyExtractor={(n) => String(n._id)}
          contentContainerStyle={{ paddingBottom: bottomPad, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={COLORS.primary} onRefresh={() => { setRefreshing(true); load(); }} />}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 80 }}>
              <Ionicons name="notifications-off-outline" size={52} color={COLORS.muted} />
              <Text style={styles.emptyTitle}>No notifications yet</Text>
            </View>
          }
          renderItem={({ item }) => {
            const route = routeForScreen(item.data?.screen);
            return (
              <TouchableOpacity
                activeOpacity={route ? 0.7 : 1}
                style={[styles.row, !item.read && styles.rowUnread]}
                onPress={() => route && router.push(route)}
              >
                <View style={styles.dot}>{!item.read && <View style={styles.dotInner} />}</View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                  <Text style={styles.body}>{item.body}</Text>
                </View>
                <Text style={styles.time}>{timeAgo(item.createdAt)}</Text>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create(themed({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  header: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  clear: { color: COLORS.muted, fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  rowUnread: { backgroundColor: COLORS.card },
  dot: { width: 10, alignItems: 'center' },
  dotInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  title: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  body: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },
  time: { color: COLORS.muted, fontSize: 12 },
  emptyTitle: { color: COLORS.muted, fontSize: 16, fontWeight: '600', marginTop: 14 },
  btn: { marginTop: 18, backgroundColor: COLORS.primary, paddingHorizontal: 28, paddingVertical: 12, borderRadius: 12 },
  btnText: { color: COLORS.onPrimary, fontWeight: '700' },
}));
