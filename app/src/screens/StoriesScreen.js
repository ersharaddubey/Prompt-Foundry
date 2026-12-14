import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Image, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, TextInput, Modal, ScrollView } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';

export default function StoriesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const openedRouteStory = useRef('');
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [stories, setStories] = useState([]);
  const [gallery, setGallery] = useState([]);
  const [people, setPeople] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [phoneImage, setPhoneImage] = useState(null);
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

  const choosePhoneImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Photo access needed', 'Allow photo access to choose a Story image from your phone.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.9,
    });
    if (!result.canceled && result.assets?.[0]) {
      setPhoneImage(result.assets[0]);
      setSelectedImage(null);
    }
  };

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
    if (!selectedImage && !phoneImage) return Alert.alert('Choose an image', 'Select an image from your phone or Prompt Foundry Gallery.');
    if (audience === 'selected' && !selectedPeople.length) return Alert.alert('Select viewers', 'Choose at least one person.');
    setCreating(true);
    try {
      const storyData = {
        caption: caption.trim(),
        audience,
        viewerIds: audience === 'selected' ? selectedPeople : [],
      };
      if (phoneImage) {
        const form = new FormData();
        form.append('image', {
          uri: phoneImage.uri,
          name: phoneImage.fileName || `story-${Date.now()}.jpg`,
          type: phoneImage.mimeType || 'image/jpeg',
        });
        Object.entries(storyData).forEach(([key, value]) => form.append(key, typeof value === 'string' ? value : JSON.stringify(value)));
        await api.post('/stories', form);
      } else {
        await api.post('/stories', { ...storyData, imageId: selectedImage._id });
      }
      setSelectedImage(null); setPhoneImage(null); setCaption(''); setSelectedPeople([]); setAudience('public');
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

  useEffect(() => {
    const requestedId = String(params.storyId || '');
    if (!requestedId || openedRouteStory.current === requestedId) return;
    const requestedStory = stories.find((item) => String(item._id) === requestedId);
    if (requestedStory) {
      openedRouteStory.current = requestedId;
      openStory(requestedStory);
    }
  }, [params.storyId, stories]);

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
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Recent Stories</Text>
            <Text style={styles.sectionHint}>{stories.length} active</Text>
          </View>
          {stories.length ? <View style={styles.bentoGrid}>
            {stories.map((item, index) => (
              <TouchableOpacity key={String(item._id)} style={[styles.storyTile, index === 0 && styles.storyTileFeature]} onPress={() => openStory(item)}>
                <Image source={{ uri: item.imageUrl }} style={styles.storyTileImage} resizeMode="cover" />
                <View style={styles.storyTileShade} />
                <View style={styles.storyTileMeta}>
                  <Text style={styles.storyTileName}>{item.owner?._id === user?._id ? 'Your story' : item.owner?.name || 'Creator'}</Text>
                  <Text style={styles.storyTileTime}>{remaining(item)}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View> : <View style={styles.emptyBento}><Ionicons name="albums-outline" size={25} color="#8A7666" /><Text style={styles.emptyBentoText}>No active Stories yet. Create the first one below.</Text></View>}
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Create a Story</Text>
            <Text style={styles.sectionHint}>Your moments</Text>
          </View>
          <View style={styles.createBento}>
            <TouchableOpacity onPress={choosePhoneImage} style={styles.phonePicker}>
              <View style={styles.phoneIcon}><Ionicons name="images-outline" size={25} color="#222222" /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.phonePickerText}>Choose from phone</Text>
                <Text style={styles.tileSubtext}>Pick any photo from your device</Text>
              </View>
              <Ionicons name="arrow-forward-circle" size={27} color="#111111" />
            </TouchableOpacity>
            {phoneImage && <TouchableOpacity onPress={() => setPhoneImage(null)} style={styles.phonePreview}>
              <Image source={{ uri: phoneImage.uri }} style={styles.phonePreviewImage} resizeMode="contain" />
              <View style={styles.phonePreviewLabel}><Text style={styles.phonePreviewLabelText}>Phone photo · Change</Text></View>
            </TouchableOpacity>}
            <View style={styles.galleryHeading}><Text style={styles.galleryTitle}>Or choose from Prompt Foundry Gallery</Text><Text style={styles.tileSubtext}>Select an existing creation</Text></View>
            {gallery.length ? <View style={styles.galleryGrid}>
              {gallery.map((item, index) => (
                <TouchableOpacity key={String(item._id)} onPress={() => { setSelectedImage(item); setPhoneImage(null); }} style={[styles.imagePick, selectedImage?._id === item._id && styles.imageSelected, index === 0 && styles.galleryFeature]}>
                  <Image source={{ uri: item.imageUrl }} style={styles.pickImage} resizeMode="cover" />
                  {selectedImage?._id === item._id && <View style={styles.check}><Ionicons name="checkmark-circle" size={24} color={COLORS.primary} /></View>}
                </TouchableOpacity>
              ))}
            </View> : <Text style={styles.emptyGallery}>No Prompt Foundry images yet. Choose from phone above.</Text>}
          </View>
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
            <TouchableOpacity disabled={creating || (!selectedImage && !phoneImage)} onPress={createStory} style={[styles.primary, ((!selectedImage && !phoneImage) || creating) && { opacity: 0.5 }]}>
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
              <TouchableOpacity onPress={() => setViewer(null)} style={styles.viewerClose}><Ionicons name="close" size={28} color="#111111" /></TouchableOpacity>
            </View>
          </View>
          {!!viewer.caption && <Text style={[styles.viewerCaption, { bottom: insets.bottom + 24 }]}>{viewer.caption}</Text>}
          {String(viewer.owner?._id || viewer.owner) === String(user?._id) && <TouchableOpacity onPress={deleteStory} style={[styles.deleteStory, { bottom: insets.bottom + 22 }]}><Ionicons name="trash-outline" size={20} color="#fff" /><Text style={{ color: '#fff', fontWeight: '700' }}>Delete Story</Text></TouchableOpacity>}
        </View>}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F7F7' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  icon: { width: 38, height: 38, justifyContent: 'center' },
  title: { color: '#4D4037', fontSize: 21, fontWeight: '600', fontFamily: 'Georgia' },
  sectionTitle: { color: '#111111', fontSize: 17, fontWeight: '700', paddingHorizontal: 14, paddingTop: 16, paddingBottom: 8 },
  help: { color: '#777777', fontSize: 12, lineHeight: 18, paddingHorizontal: 14, paddingBottom: 10 },
  muted: { color: '#777777', fontSize: 12 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 16 },
  sectionHint: { color: '#9A8879', fontSize: 11, fontWeight: '700', paddingTop: 16 },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 14 },
  storyTile: { width: '47%', height: 178, borderRadius: 18, overflow: 'hidden', backgroundColor: '#E6DCD1' },
  storyTileFeature: { width: '100%', height: 214 },
  storyTileImage: { width: '100%', height: '100%' },
  storyTileShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(35,27,21,0.18)' },
  storyTileMeta: { position: 'absolute', left: 12, right: 12, bottom: 12 },
  storyTileName: { color: '#fff', fontSize: 14, fontWeight: '800' },
  storyTileTime: { color: 'rgba(255,255,255,0.9)', fontSize: 10, marginTop: 3 },
  emptyBento: { marginHorizontal: 14, padding: 20, borderRadius: 18, backgroundColor: '#FFFFFF', alignItems: 'center', gap: 8 },
  emptyBentoText: { color: '#806E60', fontSize: 12, textAlign: 'center' },
  createBento: { marginHorizontal: 14, padding: 12, borderRadius: 22, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0D4C8' },
  phonePicker: { padding: 15, borderRadius: 16, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 12 },
  phoneIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: '#E9DED2', alignItems: 'center', justifyContent: 'center' },
  phonePickerText: { color: '#111111', fontSize: 14, fontWeight: '800' },
  tileSubtext: { color: '#958374', fontSize: 11, marginTop: 4 },
  phonePreview: { marginTop: 12, height: 210, borderRadius: 16, overflow: 'hidden', backgroundColor: '#F1F1F1' },
  phonePreviewImage: { width: '100%', height: '100%' },
  phonePreviewLabel: { position: 'absolute', right: 8, bottom: 8, backgroundColor: 'rgba(248,244,239,0.94)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  phonePreviewLabelText: { color: '#222222', fontSize: 11, fontWeight: '700' },
  galleryHeading: { paddingHorizontal: 3, paddingTop: 16, paddingBottom: 10 },
  galleryTitle: { color: '#111111', fontSize: 13, fontWeight: '800' },
  galleryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  imagePick: { width: '30%', aspectRatio: 0.82, borderRadius: 13, overflow: 'hidden', borderWidth: 1, borderColor: '#E4E4E4', backgroundColor: '#F1F1F1' },
  galleryFeature: { width: '100%', aspectRatio: 1.8 },
  emptyGallery: { color: '#777777', fontSize: 12, padding: 10 },
  imageSelected: { borderColor: COLORS.primary, borderWidth: 3 },
  pickImage: { width: '100%', height: '100%', backgroundColor: '#F1F1F1' },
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
  viewer: { flex: 1, backgroundColor: '#EDE5DC', justifyContent: 'center' },
  viewerImage: { width: '100%', height: '100%' },
  viewerTop: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 14 },
  progress: { height: 3, backgroundColor: 'rgba(81,66,55,0.22)', borderRadius: 4 },
  progressFill: { width: '100%', height: 3, backgroundColor: '#111111', borderRadius: 4 },
  viewerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12 },
  viewerName: { color: '#111111', fontSize: 14, fontWeight: '800' },
  viewerClose: { padding: 4 },
  viewerCaption: { position: 'absolute', left: 18, right: 18, color: '#111111', fontSize: 15, fontWeight: '600' },
  deleteStory: { position: 'absolute', right: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.55)', padding: 12, borderRadius: 24 },
});
