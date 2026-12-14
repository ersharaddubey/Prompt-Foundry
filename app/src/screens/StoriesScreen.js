import React, { useCallback, useState } from 'react';
import { View, Text, Image, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, TextInput, Modal, Pressable, ScrollView } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';

export default function StoriesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [stories, setStories] = useState([]);
  const [gallery, setGallery] = useState([]);
  const [people, setPeople] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedPeople, setSelectedPeople] = useState([]);
  const [audience, setAudience] = useState('public');
  const [caption, setCaption] = useState('');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [viewer, setViewer] = useState(null);

  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    try {
      const [storyRes, galleryRes] = await Promise.all([
        api.get('/stories'),
        api.get('/generate/gallery', { params: { page: 1, limit: 60 } }),
      ]);
      setStories(storyRes.data?.items || []);
      setGallery(galleryRes.data?.items || []);
    } catch (e) {
      Alert.alert('Stories unavailable', e.response?.data?.message || e.message);
    } finally { setLoading(false); }
  }, [user?._id]);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  const loadPeople = async (term = '') => {
    try {
      const { data } = await api.get('/stories/people', { params: { search: term } });
      setPeople(data?.items || []);
    } catch (e) { Alert.alert('Could not load people', e.response?.data?.message || e.message); }
  };

  const togglePerson = (id) => setSelectedPeople((current) => current.includes(id)
    ? current.filter((x) => x !== id)
    : current.length >= 100 ? current : [...current, id]);

  const createStory = async () => {
    if (!selectedImage) return Alert.alert('Choose an image', 'Select an image from your Gallery.');
    if (audience === 'selected' && !selectedPeople.length) return Alert.alert('Select viewers', 'Choose at least one person.');
    setCreating(true);
    try {
      await api.post('/stories', {
        imageId: selectedImage._id,
        caption: caption.trim(),
        audience,
        viewerIds: audience === 'selected' ? selectedPeople : [],
      });
      setSelectedImage(null); setCaption(''); setSelectedPeople([]); setAudience('public');
      await load();
      Alert.alert('Story shared', 'Your Story is now live and will disappear according to its audience rules.');
    } catch (e) { Alert.alert('Could not share Story', e.response?.data?.message || e.message); }
    finally { setCreating(false); }
  };

  const openStory = async (item) => {
    setViewer(item);
    try {
      await api.post('/stories/' + item._id + '/view');
      if (String(item.owner?._id || item.owner) !== String(user?._id)) {
        setStories((current) => current.filter((x) => x._id !== item._id || x.audience === 'public'));
      }
    } catch (_) {}
  };

  const deleteStory = async () => {
    if (!viewer || String(viewer.owner?._id || viewer.owner) !== String(user?._id)) return;
    try {
      await api.delete('/stories/' + viewer._id);
      setStories((current) => current.filter((x) => x._id !== viewer._id));
      setViewer(null);
    } catch (e) { Alert.alert('Could not delete Story', e.response?.data?.message || e.message); }
  };

  const remaining = (item) => {
    const ms = Math.max(0, new Date(item.expiresAt).getTime() - Date.now());
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    return h ? h + 'h left' : m + 'm left';
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.icon}><Ionicons name="arrow-back" size={22} color={COLORS.text} /></TouchableOpacity>
        <Text style={styles.title}>Stories</Text>
        <View style={{ width: 38 }} />
      </View>
      {!user ? <View style={styles.empty}><Text style={styles.muted}>Log in to create and view Stories.</Text><TouchableOpacity style={styles.primary} onPress={() => router.push('/login')}><Text style={styles.primaryText}>Log in</Text></TouchableOpacity></View> : (
        <ScrollView contentContainerStyle={{ paddingBottom: 36 }}>
          <Text style={styles.sectionTitle}>Recent Stories</Text>
          <FlatList horizontal showsHorizontalScrollIndicator={false} data={stories} keyExtractor={(x) => String(x._id)} contentContainerStyle={{ paddingHorizontal: 14, gap: 12 }} ListEmptyComponent={<Text style={styles.muted}>No active Stories yet.</Text>} renderItem={({ item }) => (
            <TouchableOpacity style={styles.storyBubble} onPress={() => openStory(item)}>
              <View style={styles.ring}><Image source={{ uri: item.owner?.avatar || item.imageUrl }} style={styles.avatar} /></View>
              <Text numberOfLines={1} style={styles.storyName}>{item.owner?._id === user?._id ? 'Your story' : item.owner?.name || 'Creator'}</Text>
              <Text style={styles.storyTime}>{remaining(item)}</Text>
            </TouchableOpacity>
          )} />
          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>Create a Story</Text>
          <Text style={styles.help}>Choose one of your Gallery images. A separate temporary copy is used, so your original stays safe.</Text>
          <FlatList horizontal showsHorizontalScrollIndicator={false} data={gallery} keyExtractor={(x) => String(x._id)} contentContainerStyle={{ paddingHorizontal: 14, gap: 10 }} ListEmptyComponent={<Text style={styles.muted}>No Gallery images yet.</Text>} renderItem={({ item }) => (
            <TouchableOpacity onPress={() => setSelectedImage(item)} style={[styles.imagePick, selectedImage?._id === item._id && styles.imageSelected]}>
              <Image source={{ uri: item.imageUrl }} style={styles.pickImage} />
              {selectedImage?._id === item._id && <View style={styles.check}><Ionicons name="checkmark-circle" size={24} color={COLORS.primary} /></View>}
            </TouchableOpacity>
          )} />
          <View style={styles.form}>
            <TextInput value={caption} onChangeText={setCaption} placeholder="Add a caption (optional)" placeholderTextColor={COLORS.muted} maxLength={240} style={styles.input} />
            <Text style={styles.sectionTitle}>Who can view?</Text>
            <View style={styles.audienceRow}>
              <TouchableOpacity onPress={() => setAudience('public')} style={[styles.audience, audience === 'public' && styles.audienceActive]}><Ionicons name="globe-outline" size={17} color={audience === 'public' ? '#fff' : COLORS.text} /><Text style={[styles.audienceText, audience === 'public' && styles.audienceTextActive]}>Public · 24h</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => { setAudience('selected'); if (!people.length) loadPeople(); }} style={[styles.audience, audience === 'selected' && styles.audienceActive]}><Ionicons name="people-outline" size={17} color={audience === 'selected' ? '#fff' : COLORS.text} /><Text style={[styles.audienceText, audience === 'selected' && styles.audienceTextActive]}>Selected people</Text></TouchableOpacity>
            </View>
            {audience === 'selected' && <>
              <Text style={styles.help}>Story disappears as soon as every person you select has viewed it, or after 24 hours.</Text>
              <TextInput value={search} onChangeText={(v) => { setSearch(v); loadPeople(v); }} placeholder="Search people by name" placeholderTextColor={COLORS.muted} style={styles.input} />
              <View style={styles.selectedCount}><Text style={styles.muted}>{selectedPeople.length} selected · choose up to 100</Text></View>
              <View style={styles.peopleList}>{people.map((person) => {
                const active = selectedPeople.includes(String(person._id));
                return <TouchableOpacity key={String(person._id)} style={styles.person} onPress={() => togglePerson(String(person._id))}>
                  <View style={styles.personAvatar}>{person.avatar ? <Image source={{ uri: person.avatar }} style={styles.personAvatarImage} /> : <Text style={styles.personInitial}>{(person.name || 'U').slice(0,1).toUpperCase()}</Text>}</View>
                  <Text style={styles.personName}>{person.name}</Text>
                  <Ionicons name={active ? 'checkbox' : 'square-outline'} size={22} color={active ? COLORS.primary : COLORS.muted} />
                </TouchableOpacity>;
              })}</View>
            </>}
            <TouchableOpacity disabled={creating || !selectedImage} onPress={createStory} style={[styles.primary, (!selectedImage || creating) && { opacity: 0.5 }]}>
              {creating ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Share Story</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
      <Modal visible={!!viewer} animationType="fade" statusBarTranslucent onRequestClose={() => setViewer(null)}>
        {viewer && <View style={styles.viewer}>
          <Image source={{ uri: viewer.imageUrl }} style={styles.viewerImage} resizeMode="contain" />
          <View style={[styles.viewerTop, { paddingTop: insets.top + 8 }]}>
            <View style={styles.progress}><View style={styles.progressFill} /></View>
            <View style={styles.viewerHeader}>
              <Text style={styles.viewerName}>{viewer.owner?.name || 'Story'} · {remaining(viewer)}</Text>
              <TouchableOpacity onPress={() => setViewer(null)} style={styles.viewerClose}><Ionicons name="close" size={28} color="#fff" /></TouchableOpacity>
            </View>
          </View>
          {!!viewer.caption && <Text style={[styles.viewerCaption, { bottom: insets.bottom + 24 }]}>{viewer.caption}</Text>}
          {String(viewer.owner?._id || viewer.owner) === String(user?._id) && <TouchableOpacity onPress={deleteStory} style={[styles.deleteStory, { bottom: insets.bottom + 22 }]}><Ionicons name="trash-outline" size={20} color="#fff" /><Text style={{ color: '#fff', fontWeight: '700' }}>Delete Story</Text></TouchableOpacity>}
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setViewer(null)} />
        </View>}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  icon: { width: 38, height: 38, justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800', paddingHorizontal: 14, paddingTop: 16, paddingBottom: 8 },
  help: { color: COLORS.muted, fontSize: 12, lineHeight: 18, paddingHorizontal: 14, paddingBottom: 10 },
  muted: { color: COLORS.muted, fontSize: 12 },
  storyBubble: { width: 76, alignItems: 'center' },
  ring: { width: 66, height: 66, borderRadius: 33, borderWidth: 2, borderColor: COLORS.primary, padding: 3 },
  avatar: { width: '100%', height: '100%', borderRadius: 30, backgroundColor: COLORS.card },
  storyName: { color: COLORS.text, fontSize: 11, marginTop: 5, maxWidth: 76 },
  storyTime: { color: COLORS.muted, fontSize: 9, marginTop: 2 },
  divider: { height: 1, backgroundColor: COLORS.border, marginTop: 16 },
  imagePick: { width: 112, height: 142, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border },
  imageSelected: { borderColor: COLORS.primary, borderWidth: 3 },
  pickImage: { width: '100%', height: '100%' },
  check: { position: 'absolute', top: 6, right: 6, backgroundColor: '#fff', borderRadius: 20 },
  form: { padding: 14 },
  input: { color: COLORS.text, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, marginBottom: 12 },
  audienceRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  audience: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, backgroundColor: COLORS.card },
  audienceActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  audienceText: { color: COLORS.text, fontSize: 11, fontWeight: '700' },
  audienceTextActive: { color: '#fff' },
  selectedCount: { paddingVertical: 4 },
  peopleList: { maxHeight: 240, marginBottom: 12, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, overflow: 'hidden' },
  person: { flexDirection: 'row', alignItems: 'center', padding: 9, gap: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  personAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  personAvatarImage: { width: '100%', height: '100%' },
  personInitial: { color: '#fff', fontWeight: '800' },
  personName: { flex: 1, color: COLORS.text, fontSize: 13, fontWeight: '600' },
  primary: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '800' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  viewer: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
  viewerImage: { width: '100%', height: '100%' },
  viewerTop: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 14 },
  progress: { height: 3, backgroundColor: 'rgba(255,255,255,0.35)', borderRadius: 4 },
  progressFill: { width: '100%', height: 3, backgroundColor: '#fff', borderRadius: 4 },
  viewerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12 },
  viewerName: { color: '#fff', fontSize: 14, fontWeight: '800' },
  viewerClose: { padding: 4 },
  viewerCaption: { position: 'absolute', left: 18, right: 18, color: '#fff', fontSize: 15, fontWeight: '600' },
  deleteStory: { position: 'absolute', right: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.55)', padding: 12, borderRadius: 24 },
});
