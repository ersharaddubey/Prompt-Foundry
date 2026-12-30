import { themed } from '../utils/themed';
import AdBanner from '../components/AdBanner';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, ScrollView, TouchableOpacity, StyleSheet, TextInput, Alert, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import api from '../api/client';
import { useReconnect } from '../utils/network';
import { getCached, setCached, userKey } from '../utils/cache';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import PostCard from '../components/community/PostCard';
import CommentsSheet from '../components/community/CommentsSheet';
import { CreatorRingRow, CreatorCardRow } from '../components/community/CreatorStrips';

const SECTIONS = [
  { key: 'trending', label: 'Trending', icon: 'flame-outline', rankIcon: 'flame', title: 'Trending Prompts', blurb: 'Prompts the community is liking, saving and remixing right now.', empty: 'Nothing is trending yet. Share a creation to get things started.' },
  { key: 'liked', label: 'Most Liked', icon: 'heart-outline', rankIcon: 'heart', title: 'Most Liked Prompts', blurb: 'The all-time favourite prompts, ranked by likes.', empty: 'No posts have been liked yet.' },
  { key: 'new', label: 'New Creators', icon: 'sparkles-outline', title: 'New Creators', blurb: 'Fresh voices who joined the community in the last two weeks.', empty: 'No new creators this fortnight.' },
  { key: 'today', label: "Today's Best", icon: 'trophy-outline', rankIcon: 'trophy', title: "Today's Best Creations", blurb: 'The strongest creations shared in the last 24 hours.', empty: 'No creations have been shared today yet. Be the first!' },
  { key: 'featured', label: 'Featured', icon: 'star-outline', title: 'Featured Creators', blurb: 'Top creators ranked by likes, comments and remixes.', empty: 'No featured creators yet.' },
];
const RANKED = ['trending', 'liked', 'today'];
const apiMessage = (e) => e?.response?.data?.message || e?.message || 'Something went wrong.';

export default function CommunityScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [mode, setMode] = useState('feed'); // feed | saved | mine | share
  const [section, setSection] = useState('trending');
  const [creatorFilter, setCreatorFilter] = useState(null);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [featured, setFeatured] = useState(() => getCached('creators:featured') || []);
  const [newCreators, setNewCreators] = useState(() => getCached('creators:new') || []);
  const [commentsFor, setCommentsFor] = useState(null);
  const [toast, setToast] = useState('');

  const [gallery, setGallery] = useState([]);
  const [selected, setSelected] = useState(null);
  const [caption, setCaption] = useState('');
  const [sharing, setSharing] = useState(false);

  const reqId = useRef(0);
  const loadedAt = useRef(0);
  const toastTimer = useRef(null);

  const info = SECTIONS.find((s) => s.key === section) || SECTIONS[0];
  const userId = user?._id;

  const showToast = (message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 1600);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Works for the new feed (liked / saved flags) and for the older /mine shape (likes arrays).
  const normalize = useCallback((raw) => ({
    ...raw,
    // /community/mine returns the creator as a bare id, so fill in the signed-in user.
    creator: raw.creator && typeof raw.creator === 'object' ? raw.creator : { _id: raw.creator, name: user?.name, avatar: user?.avatar },
    likeCount: raw.likeCount ?? raw.likes?.length ?? 0,
    liked: typeof raw.liked === 'boolean' ? raw.liked : (raw.likes || []).some((id) => String(id) === String(userId)),
    saved: typeof raw.saved === 'boolean' ? raw.saved : (raw.saves || []).some((id) => String(id) === String(userId)),
    commentCount: raw.commentCount || 0,
    remixCount: raw.remixCount || 0,
  }), [userId, user?.name, user?.avatar]);

  const patchItem = useCallback((id, patch) => {
    setItems((prev) => prev.map((x) => (String(x._id) === String(id) ? { ...x, ...patch } : x)));
  }, []);

  const creatorFilterId = creatorFilter?._id;
  const feedKey = creatorFilterId ? null : userKey(userId, mode === 'feed' ? `community:feed:${section}` : `community:${mode}`);
  const fetchPage = useCallback(async (targetPage) => {
    if (mode === 'mine') {
      const { data } = await api.get('/community/mine');
      return { items: data?.items || [], hasMore: false };
    }
    if (mode === 'saved') {
      const { data } = await api.get('/community/saved', { params: { page: targetPage, limit: 12 } });
      return data;
    }
    const params = { section, page: targetPage, limit: 12 };
    if (creatorFilterId) params.creator = creatorFilterId;
    const { data } = await api.get('/community/feed', { params });
    return data;
  }, [mode, section, creatorFilterId]);

  const load = useCallback(async ({ silent = false } = {}) => {
    const id = ++reqId.current;
    if (!silent) setLoading(true);
    try {
      const res = await fetchPage(1);
      if (id !== reqId.current) return;
      if (feedKey) setCached(feedKey, res);
      setItems((res.items || []).map(normalize));
      setPage(1);
      setHasMore(!!res.hasMore);
      setError('');
      loadedAt.current = Date.now();
    } catch (e) {
      if (id !== reqId.current) return;
      setError(apiMessage(e));
      if (!silent) setItems([]);
    } finally {
      if (id === reqId.current) { setLoading(false); setRefreshing(false); }
    }
  }, [fetchPage, normalize, feedKey]);

  const loadCreators = useCallback(async () => {
    const [feat, fresh] = await Promise.all([
      api.get('/community/creators', { params: { type: 'featured', limit: 12 } }).then((r) => r.data?.items || [], () => null),
      api.get('/community/creators', { params: { type: 'new', limit: 12 } }).then((r) => r.data?.items || [], () => null),
    ]);
    if (feat) { setCached('creators:featured', feat); setFeatured(feat); }
    if (fresh) { setCached('creators:new', fresh); setNewCreators(fresh); }
  }, []);

  useEffect(() => {
    if (mode === 'share') return;
    const saved = feedKey ? getCached(feedKey) : null;
    setItems((saved?.items || []).map(normalize));
    setHasMore(!!saved?.hasMore);
    setPage(1);
    setError('');
    setLoading(!saved);
    loadedAt.current = Date.now();
    load({ silent: !!saved });
  }, [mode, section, creatorFilter?._id, userId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadCreators(); }, [loadCreators, userId]);

  // Coming back to the screen (after generating or posting) refreshes a stale feed quietly.
  useFocusEffect(useCallback(() => {
    if (mode !== 'share' && loadedAt.current && Date.now() - loadedAt.current > 30000) load({ silent: true });
  }, [mode, load]));

  useReconnect(() => {
    loadCreators();
    if (mode !== 'share') load({ silent: true });
  });

  const loadMore = async () => {
    if (!hasMore || loadingMore || loading || mode === 'share') return;
    const id = reqId.current;
    setLoadingMore(true);
    try {
      const res = await fetchPage(page + 1);
      if (id !== reqId.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((x) => String(x._id)));
        return [...prev, ...(res.items || []).map(normalize).filter((x) => !seen.has(String(x._id)))];
      });
      setPage((p) => p + 1);
      setHasMore(!!res.hasMore);
    } catch (_) { /* keep what is already on screen */ }
    finally { setLoadingMore(false); }
  };

  const onRefresh = () => { setRefreshing(true); load({ silent: true }); loadCreators(); };

  const needLogin = useCallback(() => { router.push('/login'); }, [router]);

  const onLike = useCallback(async (item) => {
    if (!user) { needLogin(); return; }
    const next = !item.liked;
    patchItem(item._id, { liked: next, likeCount: Math.max(0, item.likeCount + (next ? 1 : -1)) });
    try {
      const { data } = await api.post(`/community/${item._id}/like`);
      patchItem(item._id, { liked: data.liked, likeCount: data.likeCount });
    } catch (e) {
      patchItem(item._id, { liked: item.liked, likeCount: item.likeCount });
      Alert.alert('Could not update like', apiMessage(e));
    }
  }, [user, needLogin, patchItem]);

  const onSave = useCallback(async (item) => {
    if (!user) { needLogin(); return; }
    const next = !item.saved;
    patchItem(item._id, { saved: next });
    try {
      const { data } = await api.post(`/community/${item._id}/save`);
      patchItem(item._id, { saved: data.saved });
      showToast(data.saved ? 'Saved to your collection' : 'Removed from saved');
      if (mode === 'saved' && !data.saved) setItems((prev) => prev.filter((x) => String(x._id) !== String(item._id)));
    } catch (e) {
      patchItem(item._id, { saved: item.saved });
      Alert.alert('Could not save', apiMessage(e));
    }
  }, [user, needLogin, patchItem, mode]);

  // Remix opens Generate with the prompt filled in. The server counts it once per person.
  const onRemix = useCallback(async (item) => {
    if (!user) { needLogin(); return; }
    let promptText = item.promptText;
    try {
      const { data } = await api.post(`/community/${item._id}/remix`);
      if (data?.promptText) promptText = data.promptText;
      patchItem(item._id, { remixCount: data.remixCount ?? item.remixCount });
    } catch (_) { /* the prompt is already here, so remixing still works */ }
    router.push({ pathname: '/(tabs)/generate', params: { prompt: promptText } });
  }, [user, needLogin, patchItem, router]);

  const onCopy = useCallback(async (item) => {
    await Clipboard.setStringAsync(item.promptText || '');
    showToast('Prompt copied');
  }, []);

  const report = useCallback((item) => {
    if (!user) { needLogin(); return; }
    const send = (reason) => api.post(`/community/${item._id}/report`, { reason })
      .then(() => Alert.alert('Thanks', 'Report submitted for review.'))
      .catch((e) => Alert.alert('Could not report', apiMessage(e)));
    Alert.alert('Report post', 'Why are you reporting this?', [
      { text: 'Inappropriate', onPress: () => send('inappropriate') },
      { text: 'Spam', onPress: () => send('spam') },
      { text: 'Copyright', onPress: () => send('copyright') },
      { text: 'Cancel', style: 'cancel' },
    ], { cancelable: true });
  }, [user, needLogin]);

  const onMenu = useCallback((item) => {
    const own = String(item.creator?._id) === String(userId);
    const buttons = [{ text: 'Copy prompt', onPress: () => onCopy(item) }];
    if (!own && item.status !== 'pending') buttons.push({ text: 'Report', style: 'destructive', onPress: () => report(item) });
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Post options', undefined, buttons, { cancelable: true });
  }, [userId, onCopy, report]);

  const openCreator = useCallback((creator) => {
    if (!creator?._id) return;
    setMode('feed');
    setCreatorFilter({ _id: creator._id, name: creator.name });
  }, []);

  const toggleFollow = async (creator) => {
    if (!user) { needLogin(); return; }
    const next = !creator.isFollowing;
    const apply = (value) => (list) => list.map((c) => (String(c._id) === String(creator._id) ? { ...c, isFollowing: value } : c));
    setFeatured(apply(next)); setNewCreators(apply(next));
    try {
      if (next) await api.post(`/follow/${creator._id}`); else await api.delete(`/follow/${creator._id}`);
    } catch (e) {
      setFeatured(apply(!next)); setNewCreators(apply(!next));
      Alert.alert('Could not update follow', apiMessage(e));
    }
  };

  const switchMode = (next) => {
    if ((next === 'saved' || next === 'mine') && !user) { needLogin(); return; }
    if (next === 'share') { loadGallery(); return; }
    setCreatorFilter(null);
    setMode(next === mode ? 'feed' : next);
  };

  const loadGallery = async () => {
    if (!user) { needLogin(); return; }
    try {
      const { data } = await api.get('/generate/gallery', { params: { page: 1, limit: 60 } });
      setGallery(Array.isArray(data?.items) ? data.items : []);
      setMode('share');
    } catch (e) { Alert.alert('Gallery unavailable', apiMessage(e)); }
  };

  const submit = async () => {
    if (!selected) { Alert.alert('Choose an image', 'Select one of your Gallery images first.'); return; }
    setSharing(true);
    try {
      const imageId = selected._id;
      const text = caption.trim();
      await api.post('/community', { imageId, caption: text });
      const inStory = await api.post('/stories', { imageId, caption: text, audience: 'public' }).then(() => true, () => false);
      setSelected(null); setCaption(''); setMode('mine');
      loadCreators();
      Alert.alert('Shared', inStory ? 'Your image is live in Community and on your Story.' : 'Your image is live in Community, but it could not be added to your Story.');
    } catch (e) { Alert.alert('Could not share', apiMessage(e)); }
    finally { setSharing(false); }
  };

  const featuredIds = useMemo(() => new Set(featured.map((c) => String(c._id))), [featured]);
  const newIds = useMemo(() => new Set(newCreators.map((c) => String(c._id))), [newCreators]);
  const ranked = mode === 'feed' && !creatorFilter && RANKED.includes(section);

  const renderItem = useCallback(({ item, index }) => {
    const creatorId = String(item.creator?._id);
    return (
      <PostCard
        item={item}
        rank={ranked && index < 10 ? index + 1 : undefined}
        rankIcon={info.rankIcon}
        badge={newIds.has(creatorId) ? 'NEW' : featuredIds.has(creatorId) ? 'FEATURED' : undefined}
        onLike={onLike} onSave={onSave} onComment={setCommentsFor} onRemix={onRemix}
        onMenu={onMenu} onCopy={onCopy} onCreator={openCreator}
      />
    );
  }, [ranked, info.rankIcon, newIds, featuredIds, onLike, onSave, onRemix, onMenu, onCopy, openCreator]);

  const header = (
    <View>
      <View style={{ alignItems: 'center', paddingVertical: 6 }}>
        <AdBanner placement="community" appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" visible />
      </View>

      {mode === 'feed' && !!creatorFilter && (
        <View style={styles.filterRow}>
          <Ionicons name="person-circle-outline" size={18} color={COLORS.primary} />
          <Text style={styles.filterText} numberOfLines={1}>Posts by {creatorFilter.name}</Text>
          <TouchableOpacity onPress={() => setCreatorFilter(null)} hitSlop={10}><Ionicons name="close-circle" size={20} color={COLORS.muted} /></TouchableOpacity>
        </View>
      )}

      {mode === 'feed' && !creatorFilter && (
        <>
          {section === 'new' && <CreatorCardRow creators={newCreators} onPress={openCreator} onFollow={toggleFollow} />}
          {section === 'featured' && <CreatorCardRow creators={featured} onPress={openCreator} onFollow={toggleFollow} />}
          {section !== 'new' && section !== 'featured' && <CreatorRingRow creators={featured} onPress={openCreator} />}
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>{info.title}</Text>
            <Text style={styles.sectionBlurb}>{info.blurb}</Text>
          </View>
        </>
      )}

      {mode === 'saved' && (
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Saved</Text>
          <Text style={styles.sectionBlurb}>Prompts you bookmarked to come back to.</Text>
        </View>
      )}
      {mode === 'mine' && (
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>My posts</Text>
          <Text style={styles.sectionBlurb}>Everything you have shared with the community.</Text>
        </View>
      )}
    </View>
  );

  const emptyText = error
    ? error
    : mode === 'mine' ? 'You have not shared any images yet.'
      : mode === 'saved' ? 'Nothing saved yet. Tap the bookmark on a post to keep it here.'
        : creatorFilter ? 'This creator has no posts yet.'
          : info.empty;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="arrow-back" size={22} color={COLORS.text} /></TouchableOpacity>
        <Text style={styles.title}>Community</Text>
        <View style={styles.headerIcons}>
          <TouchableOpacity onPress={() => switchMode('saved')} style={styles.iconBtn}><Ionicons name={mode === 'saved' ? 'bookmark' : 'bookmark-outline'} size={22} color={mode === 'saved' ? COLORS.text : COLORS.textSecondary} /></TouchableOpacity>
          <TouchableOpacity onPress={() => switchMode('mine')} style={styles.iconBtn}><Ionicons name={mode === 'mine' ? 'person-circle' : 'person-circle-outline'} size={24} color={mode === 'mine' ? COLORS.text : COLORS.textSecondary} /></TouchableOpacity>
          <TouchableOpacity onPress={() => switchMode('share')} style={styles.iconBtn}><Ionicons name={mode === 'share' ? 'add-circle' : 'add-circle-outline'} size={24} color={COLORS.primary} /></TouchableOpacity>
        </View>
      </View>

      {mode === 'feed' && (
        <View style={styles.chipsWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {SECTIONS.map((s) => {
              const active = s.key === section;
              return (
                <TouchableOpacity key={s.key} onPress={() => { setSection(s.key); setCreatorFilter(null); }} style={[styles.chip, active && styles.chipActive]} activeOpacity={0.85}>
                  <Ionicons name={s.icon} size={14} color={active ? COLORS.onPrimary : COLORS.muted} />
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{s.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {mode === 'share' ? (
        <View style={{ flex: 1 }}>
          <View style={styles.shareTop}>
            <TouchableOpacity onPress={() => setMode('feed')} style={styles.backChip}><Ionicons name="chevron-back" size={16} color={COLORS.text} /><Text style={styles.backChipText}>Feed</Text></TouchableOpacity>
          </View>
          <Text style={styles.shareHint}>Select an image you created in Prompt Foundry. It goes live in Community and on your Story right away.</Text>
          <FlatList
            data={gallery} numColumns={2} keyExtractor={(item) => String(item._id)}
            columnWrapperStyle={{ justifyContent: 'space-between', paddingHorizontal: 14 }}
            contentContainerStyle={{ paddingBottom: 24 }}
            ListEmptyComponent={<Text style={styles.emptyText}>No images in your Gallery yet.</Text>}
            renderItem={({ item }) => (
              <TouchableOpacity onPress={() => setSelected(item)} style={[styles.galleryCard, selected?._id === item._id && styles.selectedCard]}>
                <Image source={{ uri: item.imageUrl }} style={styles.galleryImage} />
                <Text style={styles.meta} numberOfLines={2}>{item.promptText}</Text>
                {selected?._id === item._id && <View style={styles.selectedMark}><Ionicons name="checkmark-circle" size={24} color={COLORS.primary} /></View>}
              </TouchableOpacity>
            )}
          />
          {!!selected && (
            <View style={styles.sharePanel}>
              <TextInput value={caption} onChangeText={setCaption} maxLength={240} placeholder="Add a caption (optional)" placeholderTextColor={COLORS.placeholder} style={styles.captionInput} />
              <TouchableOpacity style={styles.submit} onPress={submit} disabled={sharing}>
                {sharing ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={styles.submitText}>Share now</Text>}
              </TouchableOpacity>
            </View>
          )}
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item._id)}
          renderItem={renderItem}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingBottom: 32 + insets.bottom, flexGrow: 1 }}
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          refreshing={refreshing}
          onRefresh={onRefresh}
          initialNumToRender={3}
          windowSize={7}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={COLORS.primary} style={{ margin: 16 }} /> : null}
          ListEmptyComponent={
            <View style={styles.empty}>
              {loading ? <ActivityIndicator color={COLORS.primary} /> : (
                <>
                  <Ionicons name={error ? 'cloud-offline-outline' : 'people-outline'} size={42} color={COLORS.muted} />
                  <Text style={styles.emptyText}>{emptyText}</Text>
                  {!!error && <TouchableOpacity onPress={() => load()}><Text style={styles.retry}>Try again</Text></TouchableOpacity>}
                </>
              )}
            </View>
          }
        />
      )}

      <CommentsSheet
        post={commentsFor}
        user={user}
        onClose={() => setCommentsFor(null)}
        onLogin={() => { setCommentsFor(null); needLogin(); }}
        onCountChange={(id, count) => patchItem(id, { commentCount: count })}
      />

      {!!toast && <View pointerEvents="none" style={[styles.toast, { bottom: 24 + insets.bottom }]}><Text style={styles.toastText}>{toast}</Text></View>}
    </View>
  );
}

const styles = StyleSheet.create(themed({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerIcons: { flexDirection: 'row', alignItems: 'center' },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 20, fontWeight: '800', letterSpacing: 0.3, flex: 1, marginLeft: 4 },
  chipsWrap: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  chips: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { color: COLORS.muted, fontSize: 12.5, fontWeight: '700' },
  chipTextActive: { color: COLORS.onPrimary },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginVertical: 8, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14 },
  filterText: { flex: 1, color: COLORS.text, fontSize: 13, fontWeight: '700' },
  sectionHead: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10 },
  sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  sectionBlurb: { color: COLORS.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  meta: { color: COLORS.muted, fontSize: 10, padding: 8 },
  shareTop: { paddingHorizontal: 12, paddingTop: 10 },
  backChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: 14, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  backChipText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  shareHint: { color: COLORS.muted, fontSize: 12, lineHeight: 17, paddingHorizontal: 14, paddingVertical: 10 },
  galleryCard: { width: '48%', marginBottom: 12, borderRadius: 12, overflow: 'hidden', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  selectedCard: { borderColor: COLORS.primary, borderWidth: 2 },
  galleryImage: { width: '100%', aspectRatio: 0.8 },
  selectedMark: { position: 'absolute', top: 8, right: 8, backgroundColor: COLORS.card, borderRadius: 20 },
  sharePanel: { padding: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
  captionInput: { color: COLORS.text, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, marginBottom: 10 },
  submit: { alignItems: 'center', backgroundColor: COLORS.primary, borderRadius: 12, padding: 14 },
  submitText: { color: COLORS.onPrimary, fontWeight: '800' },
  empty: { flex: 1, minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 6 },
  emptyText: { color: COLORS.muted, textAlign: 'center', padding: 20, fontSize: 13, lineHeight: 19 },
  retry: { color: COLORS.primary, fontWeight: '800', fontSize: 13 },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: COLORS.cardStrong, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 },
  toastText: { color: COLORS.text, fontSize: 12.5, fontWeight: '700' },
}));
