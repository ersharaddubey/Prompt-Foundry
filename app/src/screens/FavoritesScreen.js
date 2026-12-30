import { themed } from '../utils/themed';
import React, { useState, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, TouchableOpacity, RefreshControl, Dimensions } from 'react-native';
import { Image } from 'expo-image';
import { useRouter, useFocusEffect } from 'expo-router';
import AdBanner from '../components/AdBanner';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api from '../api/client';
import { useReconnect } from '../utils/network';
import { getCached, setCached, userKey } from '../utils/cache';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { thumb } from '../utils/thumb';

const { width } = Dimensions.get('window');
const CARD_W = (width - 42) / 2;

export default function FavoritesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [isFocused, setIsFocused] = useState(false);
  const [prompts, setPrompts] = useState(() => getCached(userKey(user?._id, 'favorites')) || []);
  const [loading, setLoading] = useState(() => !getCached(userKey(user?._id, 'favorites')));
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      setPrompts([]);
      return;
    }
    try {
      const { data } = await api.get('/user/favorites');
      const next = Array.isArray(data) ? data : [];
      setCached(userKey(user._id, 'favorites'), next);
      setPrompts(next);
    } catch (e) {
      if (!getCached(userKey(user._id, 'favorites'))) setPrompts([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      const saved = getCached(userKey(user?._id, 'favorites'));
      setPrompts(saved || []);
      setLoading(!saved);
      load();
      return () => setIsFocused(false);
    }, [load])
  );

  useReconnect(load);

  const bottomPad = 70 + Math.max(insets.bottom, 10);

  if (!user) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 40, alignItems: 'center' }]}>
        <Ionicons name="heart-outline" size={56} color={COLORS.muted} />
        <Text style={styles.emptyTitle}>Login to see favorites</Text>
        <TouchableOpacity style={styles.btn} onPress={() => router.push('/login')}>
          <Text style={styles.btnText}>Log In</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
          <Ionicons name="arrow-back" size={22} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.header}>Favorites</Text>
        <View style={{ width: 32 }} />
      </View>
      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={prompts}
          keyExtractor={(item) => String(item._id)}
          numColumns={2}
          columnWrapperStyle={{ justifyContent: 'space-between', paddingHorizontal: 16 }}
          contentContainerStyle={{ paddingBottom: bottomPad }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 48 }}>
              <Ionicons name="heart-dislike-outline" size={48} color={COLORS.muted} />
              <Text style={styles.empty}>No favorites yet</Text>
            </View>
          }
          ListFooterComponent={
            <View style={{ paddingTop: 18, paddingBottom: 12, alignItems: 'center' }}>
              <AdBanner
                placement="favorites"
                appId="c7097c9d-160e-4926-9988-25e9e9338733"
                apiBase="https://api.crossindie.com"
                category="mobile_app"
                format="card"
                visible={isFocused}
              />
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              onPress={() => router.push('/detail/' + item._id)}
              activeOpacity={0.85}
            >
              <Image source={{ uri: thumb(item.imageUrl, 400) }} style={styles.img} />
              <Text style={styles.cardTitle} numberOfLines={2}>
                {item.title}
              </Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create(themed({
  container: { flex: 1, backgroundColor: 'transparent' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  header: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  card: {
    width: CARD_W,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  img: { width: '100%', height: CARD_W * 1.25, backgroundColor: COLORS.card },
  cardTitle: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
    padding: 8,
  },
  empty: { color: COLORS.muted, marginTop: 12 },
  emptyTitle: { color: COLORS.text, fontSize: 16, marginTop: 16, marginBottom: 16 },
  btn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  btnText: { color: COLORS.onPrimary, fontWeight: '700' },
}));
