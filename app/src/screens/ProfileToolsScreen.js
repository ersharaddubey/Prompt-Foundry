import { themed } from '../utils/themed';
import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, Switch } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { thumb } from '../utils/thumb';
import AdSlot from '../components/AdSlot';

export default function ProfileToolsScreen() {
  const { section = 'stats' } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [recent, setRecent] = useState([]);
  const [stats, setStats] = useState({ images: 0, saved: 0, loading: true });
  const [preferences, setPreferences] = useState({ generation: true, product: true });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user?._id) return;
    if (section === 'recent') {
      const raw = await SecureStore.getItemAsync(`pf_recent_${user._id}`);
      setRecent(raw ? JSON.parse(raw) : []);
    } else if (section === 'stats') {
      setBusy(true);
      try {
        const [gallery, favorites] = await Promise.all([
          api.get('/generate/gallery', { params: { page: 1, limit: 1 } }),
          api.get('/user/favorites'),
        ]);
        setStats({ images: Number(gallery.data?.total ?? gallery.data?.items?.length ?? 0), saved: Array.isArray(favorites.data) ? favorites.data.length : 0, loading: false });
      } catch (_) { setStats((s) => ({ ...s, loading: false })); }
      finally { setBusy(false); }
    } else if (section === 'settings') {
      const raw = await SecureStore.getItemAsync(`pf_preferences_${user._id}`);
      if (raw) setPreferences({ generation: true, product: true, ...JSON.parse(raw) });
    }
  }, [user, section]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const savePreference = async (name, value) => {
    const next = { ...preferences, [name]: value };
    setPreferences(next);
    await SecureStore.setItemAsync(`pf_preferences_${user._id}`, JSON.stringify(next));
  };

  const clearRecent = () => Alert.alert('Clear history?', 'Recently viewed prompts will be removed from this device.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Clear', style: 'destructive', onPress: async () => {
      await SecureStore.deleteItemAsync(`pf_recent_${user._id}`);
      setRecent([]);
    } },
  ]);

  const title = section === 'recent' ? 'Recently Viewed' : section === 'settings' ? 'Notifications & Preferences' : 'Creator Statistics';

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="arrow-back" size={22} color={COLORS.text} /></TouchableOpacity>
        <Text style={styles.title}>{title}</Text>
        {section === 'recent' ? <TouchableOpacity onPress={clearRecent} style={styles.iconBtn}><Ionicons name="trash-outline" size={20} color={COLORS.danger} /></TouchableOpacity> : <View style={{ width: 38 }} />}
      </View>

      {section === 'recent' ? (
        <FlatList
          ListFooterComponent={<AdSlot placement="profiletools" />}
          data={recent}
          keyExtractor={(item) => String(item._id)}
          contentContainerStyle={{ padding: 16, paddingBottom: 40, flexGrow: 1 }}
          ListEmptyComponent={<View style={styles.empty}><Ionicons name="time-outline" size={44} color={COLORS.muted} /><Text style={styles.emptyText}>No recently viewed prompts</Text><Text style={styles.subText}>Prompts you open will appear here.</Text></View>}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.recentRow} onPress={() => router.push('/detail/' + item._id)}>
              <Image source={{ uri: thumb(item.imageUrl, 200) }} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={2}>{item.title}</Text>
                <Text style={styles.subText}>{item.category || 'Prompt'} · {new Date(item.viewedAt).toLocaleDateString()}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
            </TouchableOpacity>
          )}
        />
      ) : section === 'settings' ? (
        <View style={{ padding: 18 }}>
          <Text style={styles.info}>Choose which Prompt Foundry updates you want to receive. These preferences are stored securely on this device.</Text>
          <View style={styles.preferenceRow}>
            <View style={{ flex: 1 }}><Text style={styles.rowTitle}>Generation updates</Text><Text style={styles.subText}>Show preferences for image generation updates.</Text></View>
            <Switch value={preferences.generation} onValueChange={(v) => savePreference('generation', v)} trackColor={{ true: COLORS.primary }} />
          </View>
          <View style={styles.preferenceRow}>
            <View style={{ flex: 1 }}><Text style={styles.rowTitle}>Product news</Text><Text style={styles.subText}>Show preferences for new features and announcements.</Text></View>
            <Switch value={preferences.product} onValueChange={(v) => savePreference('product', v)} trackColor={{ true: COLORS.primary }} />
          </View>
          <Text style={styles.note}>Note: These are saved preference controls only. They do not yet change server push delivery; native push notifications depend on the app build and device permissions.</Text>
        </View>
      ) : (
        <View style={styles.statsWrap}>
          {busy || stats.loading ? <ActivityIndicator color={COLORS.primary} /> : (
            <>
              <View style={styles.statCard}><Ionicons name="images-outline" size={28} color={COLORS.primary} /><Text style={styles.statNumber}>{stats.images}</Text><Text style={styles.rowTitle}>Images created</Text></View>
              <View style={styles.statCard}><Ionicons name="heart-outline" size={28} color={COLORS.primary} /><Text style={styles.statNumber}>{stats.saved}</Text><Text style={styles.rowTitle}>Saved prompts</Text></View>
              <TouchableOpacity style={styles.primaryBtn} onPress={() => router.push('/gallery')}><Text style={styles.primaryText}>Open My Gallery</Text></TouchableOpacity>
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => router.push('/favorites')}><Text style={styles.rowTitle}>Open Favorites</Text></TouchableOpacity>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create(themed({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 300 },
  emptyText: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginTop: 12 },
  subText: { color: COLORS.muted, fontSize: 12, marginTop: 4 },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, marginBottom: 10 },
  thumb: { width: 62, height: 70, borderRadius: 8, backgroundColor: COLORS.card },
  rowTitle: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  statsWrap: { flex: 1, padding: 18, justifyContent: 'center', gap: 14 },
  statCard: { alignItems: 'center', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 22, gap: 8 },
  statNumber: { color: COLORS.text, fontSize: 30, fontWeight: '800' },
  primaryBtn: { backgroundColor: COLORS.primary, padding: 14, borderRadius: 12, alignItems: 'center' },
  primaryText: { color: COLORS.onPrimary, fontWeight: '700' },
  secondaryBtn: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  info: { color: COLORS.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 },
  createRow: { flexDirection: 'row', gap: 8 },
  addBtn: { width: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primary },
  preferenceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 14, marginBottom: 12 },
  note: { color: COLORS.muted, fontSize: 11, lineHeight: 17, marginTop: 10 },
}));
