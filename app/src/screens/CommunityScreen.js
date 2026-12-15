import { CrossIndieBanner } from '@crossindie/react-native';
import React, { useCallback, useState } from 'react';
import { View, Text, Image, FlatList, TouchableOpacity, StyleSheet, TextInput, Alert, ActivityIndicator } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';

export default function CommunityScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [tab, setTab] = useState('feed');
  const [feed, setFeed] = useState([]);
  const [mine, setMine] = useState([]);
  const [gallery, setGallery] = useState([]);
  const [selected, setSelected] = useState(null);
  const [caption, setCaption] = useState('');
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    try {
      const requests = [api.get('/community', { params: { page: 1, limit: 60 } })];
      if (user) requests.push(api.get('/community/mine'));
      const [publicData, mineData] = await Promise.all(requests);
      setFeed(publicData.data?.items || []);
      setMine(mineData?.data?.items || []);
    } catch (_) {
      setFeed([]);
    } finally { setLoading(false); }
  }, [user?._id]);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  const loadGallery = async () => {
    if (!user) { router.push('/login'); return; }
    try {
      const { data } = await api.get('/generate/gallery', { params: { page: 1, limit: 60 } });
      setGallery(Array.isArray(data?.items) ? data.items : []);
      setTab('share');
    } catch (error) { Alert.alert('Gallery unavailable', error.response?.data?.message || error.message); }
  };

  const submit = async () => {
    if (!selected) { Alert.alert('Choose an image', 'Select one of your Gallery images first.'); return; }
    setSharing(true);
    try {
      const imageId = selected._id;
      const text = caption.trim();
      await api.post('/community', { imageId, caption: text });
      const inStory = await api.post('/stories', { imageId, caption: text, audience: 'public' }).then(() => true, () => false);
      setSelected(null); setCaption(''); setTab('mine');
      await load();
      Alert.alert('Shared', inStory ? 'Your image is live in Community and on your Story.' : 'Your image is live in Community, but it could not be added to your Story.');
    } catch (error) { Alert.alert('Could not share', error.response?.data?.message || error.message); }
    finally { setSharing(false); }
  };

  const like = async (item) => {
    if (!user) { router.push('/login'); return; }
    try {
      const { data } = await api.post('/community/' + item._id + '/like');
      setFeed((items) => items.map((x) => x._id === item._id ? { ...x, likeCount: data.likeCount, likes: data.liked ? [...(x.likes || []), user._id] : (x.likes || []).filter((id) => String(id) !== String(user._id)) } : x));
    } catch (error) { Alert.alert('Could not update like', error.response?.data?.message || error.message); }
  };

  const report = (item) => {
    if (!user) { router.push('/login'); return; }
    const send = (reason) => api.post(`/community/${item._id}/report`, { reason })
      .then(() => { Alert.alert('Thanks', 'Report submitted for review.'); load(); })
      .catch((error) => Alert.alert('Could not report', error.response?.data?.message || error.message));
    Alert.alert('Report post', 'Why are you reporting this?', [
      { text: 'Inappropriate', onPress: () => send('inappropriate') },
      { text: 'Spam', onPress: () => send('spam') },
      { text: 'Copyright', onPress: () => send('copyright') },
    ], { cancelable: true });
  };

  const renderPost = ({ item }) => {
    const liked = (item.likes || []).some((id) => String(id) === String(user?._id));
    return (
      <View style={styles.post}>
        <View style={styles.postHeader}><Text style={styles.creator}>{item.creator?.name || 'Prompt Foundry Creator'}</Text><Text style={styles.meta}>{new Date(item.createdAt).toLocaleDateString()}</Text></View>
        <Image source={{ uri: item.imageUrl }} style={styles.postImage} />
        {!!item.caption && <Text style={styles.caption}>{item.caption}</Text>}
        <Text style={styles.prompt} numberOfLines={3}>{item.promptText}</Text>
        <View style={styles.postFooter}>
          <TouchableOpacity style={styles.like} onPress={() => like(item)}><Ionicons name={liked ? 'heart' : 'heart-outline'} size={19} color={liked ? COLORS.danger : COLORS.muted} /><Text style={styles.meta}>{item.likeCount ?? item.likes?.length ?? 0} likes</Text></TouchableOpacity>
          {String(item.creator?._id) !== String(user?._id) && item.status === 'approved'
            ? <TouchableOpacity onPress={() => report(item)} hitSlop={10}><Text style={styles.meta}>Report</Text></TouchableOpacity>
            : <Text style={styles.meta}>{item.status === 'pending' ? 'Under review' : 'Community'}</Text>}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="arrow-back" size={22} color={COLORS.text} /></TouchableOpacity>
        <Text style={styles.title}>Creator Community</Text>
        <TouchableOpacity onPress={loadGallery} style={styles.iconBtn}><Ionicons name="add-circle-outline" size={22} color={COLORS.primary} /></TouchableOpacity>
      </View>
      <View style={styles.tabs}>
        {['feed', 'mine', 'share'].map((item) => <TouchableOpacity key={item} onPress={() => item === 'share' ? loadGallery() : setTab(item)} style={[styles.tab, tab === item && styles.tabActive]}><Text style={[styles.tabText, tab === item && styles.tabTextActive]}>{item === 'feed' ? 'Explore' : item === 'mine' ? 'My posts' : 'Share image'}</Text></TouchableOpacity>)}
      </View>
      <View style={{ alignItems: 'center', paddingBottom: 8 }}><CrossIndieBanner appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" visible /></View>
      {tab === 'share' ? (
        <View style={{ flex: 1 }}>
          <Text style={styles.shareHint}>Select an image you created in Prompt Foundry. It goes live in Community and on your Story right away.</Text>
          <FlatList data={gallery} numColumns={2} keyExtractor={(item) => String(item._id)} columnWrapperStyle={{ justifyContent: 'space-between', paddingHorizontal: 14 }} contentContainerStyle={{ paddingBottom: 24 }} ListEmptyComponent={<Text style={styles.emptyText}>No images in your Gallery yet.</Text>} renderItem={({ item }) => <TouchableOpacity onPress={() => setSelected(item)} style={[styles.galleryCard, selected?._id === item._id && styles.selectedCard]}><Image source={{ uri: item.imageUrl }} style={styles.galleryImage} /><Text style={styles.meta} numberOfLines={2}>{item.promptText}</Text>{selected?._id === item._id && <View style={styles.selectedMark}><Ionicons name="checkmark-circle" size={24} color={COLORS.primary} /></View>}</TouchableOpacity>} />
          {!!selected && <View style={styles.sharePanel}><TextInput value={caption} onChangeText={setCaption} maxLength={240} placeholder="Add a caption (optional)" placeholderTextColor={COLORS.placeholder} style={styles.captionInput} /><TouchableOpacity style={styles.submit} onPress={submit} disabled={sharing}>{sharing ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={styles.submitText}>Share now</Text>}</TouchableOpacity></View>}
        </View>
      ) : (
        <FlatList data={tab === 'feed' ? feed : mine} keyExtractor={(item) => String(item._id)} contentContainerStyle={{ padding: 14, paddingBottom: 32, flexGrow: 1 }} renderItem={renderPost} ListEmptyComponent={<View style={styles.empty}><Ionicons name="people-outline" size={42} color={COLORS.muted} /><Text style={styles.emptyText}>{loading ? 'Loading community…' : tab === 'mine' ? 'You have not shared any images yet.' : 'No community posts yet.'}</Text></View>} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  tabs: { flexDirection: 'row', gap: 8, padding: 12 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  tabActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { color: COLORS.muted, fontSize: 11, fontWeight: '700' },
  tabTextActive: { color: COLORS.onPrimary },
  post: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, overflow: 'hidden', marginBottom: 14 },
  postHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12 },
  creator: { color: COLORS.text, fontWeight: '800', fontSize: 13 },
  meta: { color: COLORS.muted, fontSize: 10 },
  postImage: { width: '100%', aspectRatio: 0.9, backgroundColor: COLORS.card },
  caption: { color: COLORS.text, fontWeight: '700', fontSize: 13, paddingHorizontal: 12, paddingTop: 10 },
  prompt: { color: COLORS.muted, fontSize: 11, lineHeight: 16, paddingHorizontal: 12, paddingTop: 6 },
  postFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12 },
  like: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shareHint: { color: COLORS.muted, fontSize: 12, lineHeight: 17, paddingHorizontal: 14, paddingBottom: 10 },
  galleryCard: { width: '48%', marginBottom: 12, borderRadius: 12, overflow: 'hidden', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  selectedCard: { borderColor: COLORS.primary, borderWidth: 2 },
  galleryImage: { width: '100%', aspectRatio: 0.8 },
  selectedMark: { position: 'absolute', top: 8, right: 8, backgroundColor: COLORS.card, borderRadius: 20 },
  sharePanel: { padding: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
  captionInput: { color: COLORS.text, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, marginBottom: 10 },
  submit: { alignItems: 'center', backgroundColor: COLORS.primary, borderRadius: 12, padding: 14 },
  submitText: { color: COLORS.onPrimary, fontWeight: '800' },
  empty: { flex: 1, minHeight: 280, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: COLORS.muted, textAlign: 'center', padding: 20 },
});
