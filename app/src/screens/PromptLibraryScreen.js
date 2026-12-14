import { CrossIndieBanner } from '@crossindie/react-native';
import React, { useCallback, useState } from 'react';
import { View, Text, Image, TextInput, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { COLORS } from '../constants/config';

export default function PromptLibraryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState(['All']);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('popular');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [prompts, cats] = await Promise.all([
        api.get('/prompts', { params: { page: 1, limit: 60, category: category === 'All' ? undefined : category, search: search.trim() || undefined, sort } }),
        api.get('/categories'),
      ]);
      setItems(Array.isArray(prompts.data?.prompts) ? prompts.data.prompts : []);
      const names = (Array.isArray(cats.data) ? cats.data : []).map((item) => item?.name).filter(Boolean);
      setCategories(['All', ...new Set(names)]);
    } catch (_) {
      setItems([]);
    } finally { setLoading(false); setRefreshing(false); }
  }, [category, search, sort]);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="arrow-back" size={22} color={COLORS.text} /></TouchableOpacity>
        <Text style={styles.title}>Prompt Library</Text>
        <View style={{ width: 38 }} />
      </View>
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={COLORS.muted} />
        <TextInput value={search} onChangeText={setSearch} placeholder="Search prompts and styles…" placeholderTextColor={COLORS.placeholder} style={styles.searchInput} returnKeyType="search" />
        {!!search && <TouchableOpacity onPress={() => setSearch('')}><Ionicons name="close-circle" size={18} color={COLORS.muted} /></TouchableOpacity>}
      </View>
      <View style={styles.sortRow}>
        <TouchableOpacity onPress={() => setSort('popular')} style={[styles.sortChip, sort === 'popular' && styles.active]}><Text style={[styles.sortText, sort === 'popular' && styles.activeText]}>Popular</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setSort('latest')} style={[styles.sortChip, sort === 'latest' && styles.active]}><Text style={[styles.sortText, sort === 'latest' && styles.activeText]}>Latest</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setSort('featured')} style={[styles.sortChip, sort === 'featured' && styles.active]}><Text style={[styles.sortText, sort === 'featured' && styles.activeText]}>Featured</Text></TouchableOpacity>
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item._id)}
        numColumns={2}
        columnWrapperStyle={{ justifyContent: 'space-between', paddingHorizontal: 14 }}
        contentContainerStyle={{ paddingBottom: 32, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.primary} />}
        ListHeaderComponent={<FlatList horizontal data={categories} keyExtractor={(item) => item} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 12 }} renderItem={({ item }) => <TouchableOpacity onPress={() => setCategory(item)} style={[styles.category, category === item && styles.active]}><Text style={[styles.sortText, category === item && styles.activeText]}>{item}</Text></TouchableOpacity>} />}
        ListEmptyComponent={loading ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} /> : <View style={styles.empty}><Ionicons name="library-outline" size={42} color={COLORS.muted} /><Text style={styles.emptyText}>No prompts found</Text></View>}
        ListFooterComponent={<View style={{ alignItems: 'center', paddingVertical: 14 }}><CrossIndieBanner appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" visible /></View>}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => router.push('/detail/' + item._id)}>
            <Image source={{ uri: item.imageUrl }} style={styles.image} />
            <Text style={styles.cardTitle} numberOfLines={2}>{item.title || 'Untitled prompt'}</Text>
            <Text style={styles.meta}>{item.likes || 0} likes · {item.uses || 0} uses</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, margin: 14, paddingHorizontal: 12, height: 44, borderRadius: 13, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  searchInput: { flex: 1, color: COLORS.text, fontSize: 13 },
  sortRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 14 },
  sortChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  category: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, marginRight: 8 },
  active: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  sortText: { color: COLORS.muted, fontSize: 11, fontWeight: '700' },
  activeText: { color: '#fff' },
  card: { width: '48%', marginBottom: 12, borderRadius: 14, overflow: 'hidden', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  image: { width: '100%', aspectRatio: 0.8, backgroundColor: COLORS.card },
  cardTitle: { color: COLORS.text, fontSize: 12, fontWeight: '700', paddingHorizontal: 9, paddingTop: 8 },
  meta: { color: COLORS.muted, fontSize: 10, padding: 9 },
  empty: { minHeight: 280, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: COLORS.muted, marginTop: 12, fontWeight: '700' },
});
