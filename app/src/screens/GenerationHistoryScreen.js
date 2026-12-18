import AdBanner from '../components/AdBanner';
import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { GENERATION_HISTORY_KEY } from '../utils/generationFeatures';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { thumb } from '../utils/thumb';

export default function GenerationHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [items, setItems] = useState([]);

  const load = useCallback(async () => {
    if (!user?._id) { setItems([]); return; }
    try {
      const raw = await SecureStore.getItemAsync(GENERATION_HISTORY_KEY(user._id));
      setItems(raw ? JSON.parse(raw) : []);
    } catch (_) { setItems([]); }
  }, [user?._id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const clear = () => Alert.alert('Clear generation history?', 'This only clears the history saved on this device. Your Gallery images will not be deleted.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Clear history', style: 'destructive', onPress: async () => {
      if (user?._id) await SecureStore.deleteItemAsync(GENERATION_HISTORY_KEY(user._id));
      setItems([]);
    } },
  ]);

  const remove = (id) => {
    const next = items.filter((item) => item.id !== id);
    setItems(next);
    if (user?._id) SecureStore.setItemAsync(GENERATION_HISTORY_KEY(user._id), JSON.stringify(next)).catch(() => {});
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="arrow-back" size={22} color={COLORS.text} /></TouchableOpacity>
        <Text style={styles.title}>Generation History</Text>
        <TouchableOpacity onPress={clear} style={styles.iconBtn}><Ionicons name="trash-outline" size={20} color={COLORS.danger} /></TouchableOpacity>
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={{ justifyContent: 'space-between', paddingHorizontal: 14 }}
        contentContainerStyle={{ paddingVertical: 14, paddingBottom: 36, flexGrow: 1 }}
        ListEmptyComponent={<View style={styles.empty}><Ionicons name="time-outline" size={46} color={COLORS.muted} /><Text style={styles.emptyTitle}>No generation history yet</Text><Text style={styles.sub}>Successfully generated or imported images will appear here. Clearing this list never deletes Gallery files.</Text><TouchableOpacity style={styles.primary} onPress={() => router.push('/(tabs)/generate')}><Text style={styles.primaryText}>Create an image</Text></TouchableOpacity></View>}
        ListFooterComponent={<View style={{ alignItems: 'center', paddingVertical: 14 }}><AdBanner appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" visible /></View>}
        ListFooterComponent={<View style={{ alignItems: 'center', paddingVertical: 14 }}><AdBanner appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" visible /></View>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Image source={{ uri: thumb(item.imageUrl, 400) }} style={styles.image} />
            <Text style={styles.prompt} numberOfLines={4}>{item.prompt || 'Image generation'}</Text>
            <Text style={styles.meta}>{item.provider || 'AI generator'} · {new Date(item.createdAt).toLocaleDateString()}</Text>
            <View style={styles.actions}>
              <TouchableOpacity onPress={() => router.push({ pathname: '/(tabs)/generate', params: { prompt: item.prompt || '' } })}><Text style={styles.actionText}>Reuse prompt</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => remove(item.id)}><Ionicons name="trash-outline" size={17} color={COLORS.danger} /></TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  empty: { flex: 1, minHeight: 360, alignItems: 'center', justifyContent: 'center', padding: 28 },
  emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginTop: 12 },
  sub: { color: COLORS.muted, fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 8 },
  primary: { backgroundColor: COLORS.primary, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12, marginTop: 18 },
  primaryText: { color: COLORS.onPrimary, fontWeight: '700' },
  card: { width: '48%', marginBottom: 12, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  image: { width: '100%', aspectRatio: 0.8, backgroundColor: COLORS.card },
  prompt: { color: COLORS.text, fontSize: 11, lineHeight: 16, paddingHorizontal: 9, paddingTop: 8 },
  meta: { color: COLORS.muted, fontSize: 9, paddingHorizontal: 9, paddingTop: 5 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 9 },
  actionText: { color: COLORS.primary, fontWeight: '700', fontSize: 11 },
});
