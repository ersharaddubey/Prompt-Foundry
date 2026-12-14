import React, { useCallback, useState } from 'react';
import { View, Text, Image, FlatList, TouchableOpacity, StyleSheet, TextInput, Alert, ActivityIndicator } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';

const storageKey = (id) => 'pf_moodboards_' + id;

export default function MoodboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [boards, setBoards] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [gallery, setGallery] = useState([]);
  const [selected, setSelected] = useState([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const activeBoard = boards.find((board) => board.id === activeId) || boards[0];

  const persist = async (next) => {
    setBoards(next);
    if (user?._id) await SecureStore.setItemAsync(storageKey(user._id), JSON.stringify(next));
  };

  const load = useCallback(async () => {
    if (!user?._id) { setLoading(false); return; }
    try {
      const [raw, images] = await Promise.all([
        SecureStore.getItemAsync(storageKey(user._id)),
        api.get('/generate/gallery', { params: { page: 1, limit: 60 } }),
      ]);
      const saved = raw ? JSON.parse(raw) : [];
      const safeBoards = Array.isArray(saved) ? saved : [];
      setBoards(safeBoards);
      setActiveId(safeBoards[0]?.id || null);
      setGallery(Array.isArray(images.data?.items) ? images.data.items : []);
    } catch (_) { setGallery([]); }
    finally { setLoading(false); }
  }, [user?._id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const createBoard = async () => {
    const value = name.trim();
    if (!value) return;
    const board = { id: String(Date.now()), name: value.slice(0, 40), items: [], createdAt: new Date().toISOString() };
    const next = [board, ...boards];
    await persist(next); setActiveId(board.id); setName('');
  };

  const toggle = (id) => setSelected((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  const addSelected = async () => {
    if (!activeBoard || !selected.length) return;
    const additions = gallery.filter((item) => selected.includes(String(item._id))).map((item) => ({ id: String(item._id), imageUrl: item.imageUrl, promptText: item.promptText || '' }));
    const next = boards.map((board) => board.id === activeBoard.id ? { ...board, items: [...(board.items || []), ...additions.filter((item) => !(board.items || []).some((x) => x.id === item.id))] } : board);
    await persist(next); setSelected([]);
  };
  const removeItem = async (itemId) => {
    const next = boards.map((board) => board.id === activeBoard?.id ? { ...board, items: (board.items || []).filter((item) => item.id !== itemId) } : board);
    await persist(next);
  };
  const deleteBoard = () => {
    if (!activeBoard) return;
    Alert.alert('Delete moodboard?', 'This removes only the moodboard arrangement. Gallery images stay safe.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { const next = boards.filter((board) => board.id !== activeBoard.id); await persist(next); setActiveId(next[0]?.id || null); } },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}><TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="arrow-back" size={22} color={COLORS.text} /></TouchableOpacity><Text style={styles.title}>Moodboard Creator</Text><TouchableOpacity onPress={deleteBoard} style={styles.iconBtn}><Ionicons name="trash-outline" size={19} color={COLORS.danger} /></TouchableOpacity></View>
      {loading ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} /> : <>
        <View style={styles.createRow}><TextInput value={name} onChangeText={setName} placeholder="New moodboard name" placeholderTextColor={COLORS.placeholder} style={styles.input} maxLength={40} /><TouchableOpacity onPress={createBoard} style={styles.addBtn}><Ionicons name="add" size={22} color="#fff" /></TouchableOpacity></View>
        <FlatList horizontal data={boards} keyExtractor={(item) => item.id} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 10 }} renderItem={({ item }) => <TouchableOpacity onPress={() => { setActiveId(item.id); setSelected([]); }} style={[styles.boardChip, activeBoard?.id === item.id && styles.activeChip]}><Text style={[styles.boardText, activeBoard?.id === item.id && styles.activeText]}>{item.name}</Text><Text style={[styles.boardCount, activeBoard?.id === item.id && styles.activeText]}>{(item.items || []).length}</Text></TouchableOpacity>} />
        <FlatList data={activeBoard?.items || []} numColumns={2} keyExtractor={(item) => item.id} columnWrapperStyle={{ justifyContent: 'space-between', paddingHorizontal: 14 }} contentContainerStyle={{ paddingBottom: 10, flexGrow: 1 }} ListHeaderComponent={<Text style={styles.section}>Board layout</Text>} ListEmptyComponent={<Text style={styles.emptyText}>Create a board and add images from your Gallery below.</Text>} renderItem={({ item }) => <View style={styles.tile}><Image source={{ uri: item.imageUrl }} style={styles.tileImage} /><TouchableOpacity style={styles.remove} onPress={() => removeItem(item.id)}><Ionicons name="close-circle" size={23} color="#fff" /></TouchableOpacity><Text style={styles.tileText} numberOfLines={2}>{item.promptText}</Text></View>} />
        <View style={styles.galleryHeader}><Text style={styles.section}>Add from Gallery</Text><TouchableOpacity onPress={addSelected} disabled={!activeBoard || !selected.length} style={[styles.addSelected, (!activeBoard || !selected.length) && { opacity: 0.4 }]}><Text style={styles.addSelectedText}>Add {selected.length || ''}</Text></TouchableOpacity></View>
        <FlatList data={gallery} horizontal keyExtractor={(item) => String(item._id)} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: Math.max(insets.bottom, 12) + 8 }} ListEmptyComponent={<Text style={styles.emptyText}>No images in Gallery yet.</Text>} renderItem={({ item }) => { const id = String(item._id); const active = selected.includes(id); return <TouchableOpacity onPress={() => toggle(id)} style={[styles.galleryTile, active && styles.selected]}><Image source={{ uri: item.imageUrl }} style={styles.galleryImage} />{active && <View style={styles.check}><Ionicons name="checkmark-circle" size={22} color={COLORS.primary} /></View>}</TouchableOpacity>; }} />
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  createRow: { flexDirection: 'row', gap: 8, padding: 14 },
  input: { flex: 1, color: COLORS.text, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 12 },
  addBtn: { width: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primary, borderRadius: 12 },
  boardChip: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 12, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, marginRight: 8 },
  activeChip: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  boardText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  boardCount: { color: COLORS.muted, fontSize: 10, marginTop: 3 },
  activeText: { color: '#fff' },
  section: { color: COLORS.text, fontWeight: '800', fontSize: 14, paddingHorizontal: 14, paddingVertical: 9 },
  emptyText: { color: COLORS.muted, fontSize: 12, textAlign: 'center', padding: 22 },
  tile: { width: '48%', marginBottom: 10, borderRadius: 12, overflow: 'hidden', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  tileImage: { width: '100%', aspectRatio: 0.85 },
  remove: { position: 'absolute', top: 6, right: 6, backgroundColor: '#0008', borderRadius: 16 },
  tileText: { color: COLORS.muted, fontSize: 10, padding: 8 },
  galleryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addSelected: { marginRight: 14, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 10, backgroundColor: COLORS.primary },
  addSelectedText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  galleryTile: { width: 76, height: 94, marginRight: 8, borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  selected: { borderColor: COLORS.primary },
  galleryImage: { width: '100%', height: '100%' },
  check: { position: 'absolute', right: 4, top: 4, backgroundColor: '#fff', borderRadius: 20 },
});
