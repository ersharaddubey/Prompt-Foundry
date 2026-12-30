import { themed } from '../utils/themed';
import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, TextInput, Modal, ScrollView } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { useReconnect } from '../utils/network';
import { activeStories, getCached, setCached, userKey } from '../utils/cache';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { groupStoriesForViewer, ownerIdOf, timeLeft, MAX_STORY_IMAGES } from '../utils/storyGroups';
import Avatar from '../components/Avatar';
import StoryViewer from '../components/StoryViewer';
import { compressForUpload } from '../utils/imageCompress';
import { thumb } from '../utils/thumb';
import AdSlot from '../components/AdSlot';

export default function StoriesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [stories, setStories] = useState(() => activeStories(getCached(userKey(user?._id, 'stories'))));
  const [gallery, setGallery] = useState(() => getCached(userKey(user?._id, 'gallery')) || []);
  const [people, setPeople] = useState([]);
  // Everything chosen for the next Story, in order. Phone and Gallery images can be mixed.
  const [picked, setPicked] = useState([]);
  const [selectedPeople, setSelectedPeople] = useState([]);
  const [audience, setAudience] = useState('public');
  const [caption, setCaption] = useState('');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [loading, setLoading] = useState(() => !getCached(userKey(user?._id, 'stories')));
  const [viewer, setViewer] = useState(null); // { ownerId, slides, index }
  const myId = String(user?._id || '');
  const groups = useMemo(() => groupStoriesForViewer(stories, myId).all, [stories, myId]);

  const load = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    try {
      const [storyRes, galleryRes] = await Promise.all([
        api.get('/stories'),
        api.get('/generate/gallery', { params: { page: 1, limit: 60 } }),
      ]);
      setCached(userKey(user._id, 'stories'), storyRes.data?.items || []);
      setCached(userKey(user._id, 'gallery'), galleryRes.data?.items || []);
      setStories(storyRes.data?.items || []);
      setGallery(galleryRes.data?.items || []);
    } catch (e) {
      if (!getCached(userKey(user._id, 'stories'))) Alert.alert('Stories unavailable', e.response?.data?.message || e.message);
    } finally { setLoading(false); }
  }, [user?._id]);

  useFocusEffect(useCallback(() => {
    const saved = getCached(userKey(user?._id, 'stories'));
    setStories(activeStories(saved));
    setGallery(getCached(userKey(user?._id, 'gallery')) || []);
    setLoading(!saved);
    load();
  }, [load]));

  useReconnect(load);

  // ---------- choosing images ----------
  const choosePhoneImages = async () => {
    const room = MAX_STORY_IMAGES - picked.length;
    if (room <= 0) return Alert.alert('Limit reached', `A Story can have up to ${MAX_STORY_IMAGES} images.`);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: room,
      allowsEditing: false,
      quality: 1, // we shrink the photos ourselves right below
    });
    if (result.canceled || !result.assets?.length) return;
    // Shrink every photo as soon as it is chosen, so uploads are always small (a few hundred KB).
    setPreparing(true);
    try {
      const prepared = [];
      for (let i = 0; i < Math.min(result.assets.length, room); i += 1) {
        const small = await compressForUpload(result.assets[i], i);
        prepared.push({ key: `phone-${Date.now()}-${i}`, source: 'phone', ...small });
      }
      setPicked((current) => [...current, ...prepared].slice(0, MAX_STORY_IMAGES));
    } finally { setPreparing(false); }
  };

  const toggleGalleryImage = (item) => {
    const key = `gallery-${item._id}`;
    setPicked((current) => {
      if (current.some((p) => p.key === key)) return current.filter((p) => p.key !== key);
      if (current.length >= MAX_STORY_IMAGES) {
        Alert.alert('Limit reached', `A Story can have up to ${MAX_STORY_IMAGES} images.`);
        return current;
      }
      return [...current, { key, source: 'gallery', uri: item.imageUrl, imageId: item._id, sourcePromptId: item.sourcePromptId ? String(item.sourcePromptId) : null }];
    });
  };

  const removePicked = (key) => setPicked((current) => current.filter((p) => p.key !== key));
  const pickedIndex = (key) => picked.findIndex((p) => p.key === key);

  const loadPeople = async (term = '') => {
    try {
      const { data } = await api.get('/stories/people', { params: { search: term } });
      setPeople(data?.items || []);
    } catch (e) { Alert.alert('Could not load people', e.response?.data?.message || e.message); }
  };

  const togglePerson = (id) => setSelectedPeople((current) => current.includes(id)
    ? current.filter((x) => x !== id)
    : current.length >= 100 ? current : [...current, id]);

  // ---------- sharing ----------
  const createStory = async () => {
    if (!picked.length) return Alert.alert('Choose images', 'Select one or more images from your phone or Prompt Foundry Gallery.');
    if (audience === 'selected' && !selectedPeople.length) return Alert.alert('Select viewers', 'Choose at least one person.');
    setCreating(true);
    const created = [];
    try {
      const batchId = `${myId}-${Date.now().toString(36)}`; // every Share = its own circle for me
      const base = { batchId, caption: caption.trim(), audience, viewerIds: audience === 'selected' ? selectedPeople : [] };
      // One request per image keeps every upload small; the slides appear together as one Story in order.
      for (let i = 0; i < picked.length; i += 1) {
        const label = `${i + 1} of ${picked.length}`;
        const item = picked[i];
        let file = item.source === 'phone' ? item : null; // phone photos were already shrunk when chosen
        const temp = [];
        if (!file) {
          // Gallery image: download it, shrink it on the phone, then upload the small copy.
          try {
            setProgressText(`Resizing photo ${label}…`);
            const target = `${FileSystem.cacheDirectory}story-src-${Date.now()}-${i}.jpg`;
            const downloaded = await FileSystem.downloadAsync(item.uri, target);
            temp.push(downloaded.uri);
            const small = await compressForUpload({ uri: downloaded.uri }, i);
            if (small.uri !== downloaded.uri) temp.push(small.uri);
            file = small.size ? small : null;
          } catch (_) { file = null; }
        }
        setProgressText(`Uploading photo ${label}…`);
        let res;
        if (file) {
          const form = new FormData();
          form.append('image', { uri: file.uri, name: file.name, type: file.type });
          Object.entries(base).forEach(([key, value]) => form.append(key, typeof value === 'string' ? value : JSON.stringify(value)));
          res = await api.post('/stories', form, { timeout: 60000 });
        } else {
          // Fallback: let the server copy the Gallery image itself.
          res = await api.post('/stories', { ...base, imageId: item.imageId }, { timeout: 60000 });
        }
        temp.forEach((uri) => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}));
        if (res.data?.item?._id) created.push(res.data.item._id);
      }
      const wasPublic = audience === 'public';
      const faceCandidates = picked
        .filter((p) => p.source === 'gallery' && p.sourcePromptId && p.uri)
        .map((p) => ({ promptId: p.sourcePromptId, imageUrl: p.uri }));
      setPicked([]); setCaption(''); setSelectedPeople([]); setAudience('public');
      await load();
      const finishMsg = picked.length > 1
        ? `${picked.length} images are now live as one Story.`
        : 'Your Story is now live and will disappear according to its audience rules.';
      if (wasPublic && faceCandidates.length) {
        const face = faceCandidates[0];
        Alert.alert(
          'Update main gallery image?',
          'Do you want to use this image as the new face for the prompt in the main gallery? Fresh faces keep the feed interesting for everyone.',
          [
            { text: 'No, thanks', style: 'cancel' },
            {
              text: 'Yes, update',
              onPress: async () => {
                try {
                  await api.post(`/prompts/${face.promptId}/community-face`, { imageUrl: face.imageUrl });
                  Alert.alert('Updated', 'The main prompt image in the gallery was updated with your photo.');
                } catch (err) {
                  Alert.alert('Could not update', err.response?.data?.message || err.message || 'Try again later.');
                }
              },
            },
          ]
        );
      } else {
        Alert.alert('Story shared', finishMsg);
      }
    } catch (e) {
      // Keep it all-or-nothing: remove slides that were already posted in this attempt.
      await Promise.all(created.map((id) => api.delete('/stories/' + id).catch(() => {})));
      Alert.alert('Could not share Story', (e.response?.status === 413 ? 'This photo is still too large to upload. Remove it and try another.' : (e.response?.data?.message || e.message)) + (created.length ? '\n\nNothing was posted. Please try again.' : ''));
    } finally { setCreating(false); setProgressText(''); }
  };

  // ---------- viewer ----------
  const openGroup = (group) => setViewer({ ownerId: group.ownerId, name: group.owner?.name, slides: group.slides, index: 0 });

  const onViewerClose = (viewed) => {
    // Selected-audience Stories I have viewed no longer need to be listed for me.
    if (viewed.size) setStories((current) => current.filter((x) => !viewed.has(String(x._id)) || x.audience === 'public' || ownerIdOf(x) === myId));
  };

  const cantShare = creating || preparing || !picked.length;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.icon}><Ionicons name="arrow-back" size={22} color={COLORS.text} /></TouchableOpacity>
        <Text style={styles.title}>Stories</Text>
        <View style={{ width: 38 }} />
      </View>
      {!user ? <View style={styles.empty}><Text style={styles.muted}>Log in to create and view Stories.</Text><TouchableOpacity style={styles.primary} onPress={() => router.push('/login')}><Text style={styles.primaryText}>Log in</Text></TouchableOpacity></View> : (
        <ScrollView contentContainerStyle={{ paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Recent Stories</Text>
            <Text style={styles.sectionHint}>{groups.length} {groups.length === 1 ? 'story' : 'stories'} · {stories.length} {stories.length === 1 ? 'photo' : 'photos'}</Text>
          </View>
          {loading && !stories.length ? <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 24 }} /> : groups.length ? <View style={styles.bentoGrid}>
            {groups.map((group, index) => {
              const count = group.slides.length;
              return (
                <TouchableOpacity key={group.batchKey} style={[styles.storyTile, index === 0 && styles.storyTileFeature]} onPress={() => openGroup(group)} activeOpacity={0.9}>
                  <Image source={{ uri: thumb(group.cover.imageUrl, 400) }} style={styles.storyTileImage} contentFit="cover" />
                  <View style={styles.storyTileShade} />
                  {count > 1 && <View style={styles.tileSegments}>
                    {group.slides.slice(0, MAX_STORY_IMAGES).map((s) => <View key={String(s._id)} style={styles.tileSegment} />)}
                  </View>}
                  {count > 1 && <View style={styles.countBadge}><Ionicons name="layers" size={12} color={COLORS.text} /><Text style={styles.countBadgeText}>{count}</Text></View>}
                  <View style={styles.storyTileMeta}>
                    <Text style={styles.storyTileName} numberOfLines={1}>{group.ownerId === myId ? 'Your story' : group.owner?.name || 'Creator'}</Text>
                    <Text style={styles.storyTileTime}>{count > 1 ? `${count} photos · ` : ''}{timeLeft(group.expiresAt)}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View> : <View style={styles.emptyBento}><Ionicons name="albums-outline" size={25} color={COLORS.muted} /><Text style={styles.emptyBentoText}>No active Stories yet. Create the first one below.</Text></View>}

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Create a Story</Text>
            <Text style={styles.sectionHint}>{picked.length}/{MAX_STORY_IMAGES} selected</Text>
          </View>
          <View style={styles.createBento}>
            <TouchableOpacity onPress={choosePhoneImages} disabled={preparing || creating} style={[styles.phonePicker, preparing && { opacity: 0.6 }]}>
              <View style={styles.phoneIcon}><Ionicons name="images-outline" size={25} color={COLORS.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.phonePickerText}>Choose from phone</Text>
                <Text style={styles.tileSubtext}>{preparing ? 'Making photos smaller…' : `Select up to ${MAX_STORY_IMAGES} photos at once · auto-resized`}</Text>
              </View>
              {preparing ? <ActivityIndicator color={COLORS.primary} /> : <Ionicons name="add-circle" size={27} color={COLORS.primary} />}
            </TouchableOpacity>

            {picked.length > 0 && <View style={styles.pickedWrap}>
              <Text style={styles.galleryTitle}>Your Story · {picked.length} {picked.length === 1 ? 'photo' : 'photos'} <Text style={styles.tileSubtext}>(shown in this order)</Text></Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pickedRow}>
                {picked.map((item, i) => (
                  <View key={item.key} style={styles.pickedItem}>
                    <Image source={{ uri: item.uri }} style={styles.pickedImage} contentFit="cover" />
                    <View style={styles.pickedNumber}><Text style={styles.pickedNumberText}>{i + 1}</Text></View>
                    <TouchableOpacity style={styles.pickedRemove} onPress={() => removePicked(item.key)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Ionicons name="close" size={14} color={COLORS.onPrimary} />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            </View>}

            <View style={styles.galleryHeading}><Text style={styles.galleryTitle}>Or choose from Prompt Foundry Gallery</Text><Text style={styles.tileSubtext}>Tap to select more than one</Text></View>
            {gallery.length ? <View style={styles.galleryGrid}>
              {gallery.map((item) => {
                const idx = pickedIndex(`gallery-${item._id}`);
                const on = idx >= 0;
                return (
                  <TouchableOpacity key={String(item._id)} onPress={() => toggleGalleryImage(item)} style={[styles.imagePick, on && styles.imageSelected]} activeOpacity={0.85}>
                    <Image source={{ uri: thumb(item.imageUrl, 300) }} style={styles.pickImage} contentFit="cover" />
                    {on && <View style={styles.pickOrder}><Text style={styles.pickOrderText}>{idx + 1}</Text></View>}
                  </TouchableOpacity>
                );
              })}
            </View> : <Text style={styles.emptyGallery}>No Prompt Foundry images yet. Choose from phone above.</Text>}
          </View>

          <View style={styles.form}>
            <TextInput value={caption} onChangeText={setCaption} placeholder="Add a caption (optional)" placeholderTextColor={COLORS.placeholder} maxLength={240} style={styles.input} />
            <Text style={styles.formTitle}>Who can view?</Text>
            <View style={styles.audienceRow}>
              <TouchableOpacity onPress={() => setAudience('public')} style={[styles.audience, audience === 'public' && styles.audienceActive]}><Ionicons name="people-outline" size={17} color={audience === 'public' ? COLORS.onPrimary : COLORS.text} /><Text style={[styles.audienceText, audience === 'public' && styles.audienceTextActive]}>Everyone · 24h</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => { setAudience('selected'); if (!people.length) loadPeople(); }} style={[styles.audience, audience === 'selected' && styles.audienceActive]}><Ionicons name="people-outline" size={17} color={audience === 'selected' ? COLORS.onPrimary : COLORS.text} /><Text style={[styles.audienceText, audience === 'selected' && styles.audienceTextActive]}>Selected followers</Text></TouchableOpacity>
            </View>
            {audience === 'selected' && <>
              <Text style={styles.help}>Each photo disappears as soon as every person you select has viewed it, or after 24 hours.</Text>
              <TextInput value={search} onChangeText={(v) => { setSearch(v); loadPeople(v); }} placeholder="Search followers by name" placeholderTextColor={COLORS.placeholder} style={styles.input} />
              <View style={styles.selectedCount}><Text style={styles.muted}>{selectedPeople.length} selected · choose up to 100</Text></View>
              <View style={styles.peopleList}>{people.length === 0 && <Text style={[styles.muted, { padding: 12 }]}>No followers found. Share your Profile ID so people can follow you.</Text>}{people.map((person) => {
                const active = selectedPeople.includes(String(person._id));
                return <TouchableOpacity key={String(person._id)} style={styles.person} onPress={() => togglePerson(String(person._id))}>
                  <Avatar avatar={person.avatar} name={person.name} size={34} />
                  <Text style={styles.personName}>{person.name}</Text>
                  <Ionicons name={active ? 'checkbox' : 'square-outline'} size={22} color={active ? COLORS.primary : COLORS.muted} />
                </TouchableOpacity>;
              })}</View>
            </>}
            <TouchableOpacity disabled={cantShare} onPress={createStory} style={[styles.primary, cantShare && { opacity: 0.5 }]}>
              {creating ? <View style={styles.sharingRow}><ActivityIndicator color={COLORS.onPrimary} /><Text style={styles.primaryText}>{progressText || 'Sharing…'}</Text></View>
                : <Text style={styles.primaryText}>{picked.length > 1 ? `Share Story (${picked.length} photos)` : 'Share Story'}</Text>}
            </TouchableOpacity>
          </View>
          <AdSlot placement="stories" />
        </ScrollView>
      )}

      <Modal visible={creating} transparent animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
        <View style={styles.uploadBackdrop}>
          <View style={styles.uploadCard}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.uploadTitle}>{progressText || 'Preparing…'}</Text>
            <Text style={styles.uploadHint}>Please keep the app open</Text>
          </View>
        </View>
      </Modal>

      <StoryViewer viewer={viewer} setViewer={setViewer} myId={myId} onClose={onViewerClose} onSlideDeleted={(id) => setStories((c) => c.filter((x) => x._id !== id))} onLikeChange={(id, liked) => setStories((c) => c.map((x) => (String(x._id) === String(id) ? { ...x, liked } : x)))} />
    </View>
  );
}

const styles = StyleSheet.create(themed({
  container: { flex: 1, backgroundColor: COLORS.cardStrong },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  icon: { width: 38, height: 38, justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 21, fontWeight: '600', fontFamily: 'Georgia' },
  sectionTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700', paddingHorizontal: 14, paddingTop: 16, paddingBottom: 8 },
  formTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700', paddingTop: 4, paddingBottom: 8 },
  help: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18, paddingBottom: 10 },
  muted: { color: COLORS.textSecondary, fontSize: 12 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 16 },
  sectionHint: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700', paddingTop: 16 },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, paddingHorizontal: 14 },
  storyTile: { width: '48%', height: 190, borderRadius: 18, overflow: 'hidden', backgroundColor: COLORS.border },
  storyTileFeature: { width: '100%', height: 230 },
  storyTileImage: { width: '100%', height: '100%' },
  storyTileShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17,17,17,0.18)' },
  tileSegments: { position: 'absolute', top: 8, left: 10, right: 10, flexDirection: 'row', gap: 3 },
  tileSegment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(26,31,36,0.9)' },
  countBadge: { position: 'absolute', top: 18, right: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(26,31,36,0.95)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  countBadgeText: { color: COLORS.text, fontSize: 11, fontWeight: '800' },
  storyTileMeta: { position: 'absolute', left: 12, right: 12, bottom: 12 },
  storyTileName: { color: '#fff', fontSize: 14, fontWeight: '800' },
  storyTileTime: { color: 'rgba(26,31,36,0.95)', fontSize: 11, marginTop: 3 },
  emptyBento: { marginHorizontal: 14, padding: 20, borderRadius: 18, backgroundColor: COLORS.card, alignItems: 'center', gap: 8 },
  emptyBentoText: { color: COLORS.textSecondary, fontSize: 12, textAlign: 'center' },
  createBento: { marginHorizontal: 14, padding: 12, borderRadius: 22, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  phonePicker: { padding: 15, borderRadius: 16, backgroundColor: COLORS.cardStrong, flexDirection: 'row', alignItems: 'center', gap: 12 },
  phoneIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: COLORS.cardStrong, alignItems: 'center', justifyContent: 'center' },
  phonePickerText: { color: COLORS.text, fontSize: 14, fontWeight: '800' },
  tileSubtext: { color: COLORS.textSecondary, fontSize: 11, marginTop: 4, fontWeight: '500' },
  pickedWrap: { marginTop: 14 },
  pickedRow: { gap: 10, paddingTop: 10, paddingRight: 6 },
  pickedItem: { width: 86, height: 118, borderRadius: 14, backgroundColor: COLORS.cardStrong },
  pickedImage: { width: '100%', height: '100%', borderRadius: 14 },
  pickedNumber: { position: 'absolute', left: 6, bottom: 6, minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  pickedNumberText: { color: COLORS.text, fontSize: 11, fontWeight: '800' },
  pickedRemove: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: COLORS.primary, borderWidth: 2, borderColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  galleryHeading: { paddingHorizontal: 3, paddingTop: 18, paddingBottom: 10 },
  galleryTitle: { color: COLORS.text, fontSize: 13, fontWeight: '800' },
  galleryGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  imagePick: { width: '32%', aspectRatio: 0.82, borderRadius: 13, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent', backgroundColor: COLORS.cardStrong },
  emptyGallery: { color: COLORS.textSecondary, fontSize: 12, padding: 10 },
  imageSelected: { borderColor: COLORS.primary },
  pickImage: { width: '100%', height: '100%', backgroundColor: COLORS.cardStrong },
  pickOrder: { position: 'absolute', top: 6, right: 6, minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 12, backgroundColor: COLORS.primary, borderWidth: 2, borderColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  pickOrderText: { color: COLORS.onPrimary, fontSize: 12, fontWeight: '800' },
  form: { padding: 14 },
  input: { color: COLORS.text, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, marginBottom: 12 },
  audienceRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  audience: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, backgroundColor: COLORS.card },
  audienceActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  audienceText: { color: COLORS.text, fontSize: 11, fontWeight: '700' },
  audienceTextActive: { color: COLORS.onPrimary },
  selectedCount: { paddingVertical: 4 },
  peopleList: { maxHeight: 240, marginBottom: 12, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, overflow: 'hidden' },
  person: { flexDirection: 'row', alignItems: 'center', padding: 9, gap: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  personAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  personAvatarImage: { width: '100%', height: '100%' },
  personInitial: { color: COLORS.onPrimary, fontWeight: '800' },
  personName: { flex: 1, color: COLORS.text, fontSize: 13, fontWeight: '600' },
  primary: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 8 },
  primaryText: { color: COLORS.onPrimary, fontWeight: '800' },
  uploadBackdrop: { flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', alignItems: 'center', justifyContent: 'center', padding: 32 },
  uploadCard: { minWidth: 220, backgroundColor: COLORS.card, borderRadius: 22, paddingVertical: 26, paddingHorizontal: 30, alignItems: 'center', gap: 14 },
  uploadTitle: { color: COLORS.text, fontSize: 15, fontWeight: '800', textAlign: 'center' },
  uploadHint: { color: COLORS.textSecondary, fontSize: 12 },
  sharingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  viewer: { flex: 1, backgroundColor: COLORS.cardStrong, justifyContent: 'center' },
  viewerImage: { width: '100%', height: '100%' },
  tapZones: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  tapPrev: { flex: 1 },
  tapNext: { flex: 2 },
  viewerTop: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 14 },
  progressRow: { flexDirection: 'row', gap: 4 },
  progress: { flex: 1, height: 3, backgroundColor: 'rgba(17,17,17,0.22)', borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 3, width: '100%', backgroundColor: COLORS.primary, borderRadius: 4 },
  viewerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12 },
  viewerName: { flex: 1, color: COLORS.text, fontSize: 14, fontWeight: '800' },
  viewerClose: { padding: 4 },
  captionWrap: { position: 'absolute', left: 18, right: 18, backgroundColor: 'rgba(26,31,36,0.92)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  viewerCaption: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  deleteStory: { position: 'absolute', right: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.primary, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 24 },
  deleteText: { color: COLORS.onPrimary, fontWeight: '700' },
}));
