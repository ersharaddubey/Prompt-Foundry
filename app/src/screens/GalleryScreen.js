import { themed } from '../utils/themed';
import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl, Alert } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { useReconnect } from '../utils/network';
import { getCached, setCached, userKey } from '../utils/cache';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { shareText } from '../utils/share';
import AdSlot from '../components/AdSlot';

export default function GalleryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [items, setItems] = useState(() => getCached(userKey(user?._id, 'gallery')) || []);
  const [loading, setLoading] = useState(() => !getCached(userKey(user?._id, 'gallery')));
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) { setItems([]); setLoading(false); setRefreshing(false); return; }
    try {
      const { data } = await api.get('/generate/gallery', { params: { page: 1, limit: 60 } });
      const next = Array.isArray(data?.items) ? data.items : [];
      setCached(userKey(user._id, 'gallery'), next);
      setItems(next);
    } catch (e) {
      if (!getCached(userKey(user._id, 'gallery'))) Alert.alert('Gallery unavailable', e.response?.data?.message || e.message || 'Could not load your images.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => {
    const saved = getCached(userKey(user?._id, 'gallery'));
    setItems(saved || []);
    setLoading(!saved);
    load();
  }, [load]));

  useReconnect(load);

  const remove = (item) => {
    Alert.alert('Delete image?', 'This image will be removed from your Prompt Foundry Gallery.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await api.delete('/generate/gallery/' + item._id); const next = items.filter((x) => x._id !== item._id); setCached(userKey(user._id, 'gallery'), next); setItems(next); }
        catch (e) { Alert.alert('Delete failed', e.response?.data?.message || e.message); }
      } },
    ]);
  };

  if (!user) return (
    <View style={[styles.center, { paddingTop: insets.top }]}>
      <Ionicons name="images-outline" size={48} color={COLORS.muted} />
      <Text style={styles.emptyTitle}>Login to view your Gallery</Text>
      <TouchableOpacity style={styles.primaryBtn} onPress={() => router.push('/login')}><Text style={styles.primaryText}>Log In</Text></TouchableOpacity>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={COLORS.text} /></TouchableOpacity>
        <Text style={styles.title}>My Gallery</Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/generate')} style={styles.back}><Ionicons name="add" size={24} color={COLORS.primary} /></TouchableOpacity>
      </View>
      {loading ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 36 }} /> : (
        <FlatList
          ListFooterComponent={<AdSlot placement="gallery" />}
          data={items}
          keyExtractor={(item) => String(item._id)}
          numColumns={2}
          columnWrapperStyle={{ justifyContent: 'space-between', paddingHorizontal: 14 }}
          contentContainerStyle={{ paddingBottom: 36, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.primary} />}
          ListEmptyComponent={<View style={styles.empty}><Ionicons name="image-outline" size={46} color={COLORS.muted} /><Text style={styles.emptyTitle}>No generated images yet</Text><Text style={styles.emptySub}>Images saved by the Image editor appear here. Generator imports are in History.</Text><TouchableOpacity style={styles.primaryBtn} onPress={() => router.push('/(tabs)/generate')}><Text style={styles.primaryText}>Start generating</Text></TouchableOpacity></View>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Image source={{ uri: item.imageUrl }} style={styles.image} />
              <Text style={styles.prompt} numberOfLines={3}>{item.promptText}</Text>
              <View style={styles.cardFooter}>
                <Text style={styles.ratio}>{item.ratio || '3:4'}</Text>
                <TouchableOpacity onPress={() => shareText(`${item.imageUrl}\nMade with Prompt Foundry`).catch(() => {})} hitSlop={10}><Ionicons name="share-social-outline" size={18} color={COLORS.primary} /></TouchableOpacity>
                <TouchableOpacity onPress={() => remove(item)} hitSlop={10}><Ionicons name="trash-outline" size={18} color={COLORS.danger} /></TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create(themed({
  container: { flex: 1, backgroundColor: 'transparent' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, minHeight: 360 },
  emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginTop: 14, textAlign: 'center' },
  emptySub: { color: COLORS.muted, fontSize: 13, textAlign: 'center', marginTop: 8, marginBottom: 18 },
  primaryBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12, marginTop: 18 },
  primaryText: { color: COLORS.onPrimary, fontWeight: '700' },
  card: { width: '48%', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, overflow: 'hidden', marginBottom: 12 },
  image: { width: '100%', aspectRatio: 0.8, backgroundColor: COLORS.card },
  prompt: { color: COLORS.text, fontSize: 11, lineHeight: 16, padding: 9, minHeight: 48 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, paddingBottom: 10 },
  ratio: { color: COLORS.muted, fontSize: 10 },
}));
