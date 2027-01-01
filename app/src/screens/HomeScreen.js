import { themed } from '../utils/themed';
import React, { useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput, ActivityIndicator, AppState, Dimensions, RefreshControl, FlatList, ScrollView, Platform } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import AdBanner from '../components/AdBanner';
import api from '../api/client';
import { useReconnect } from '../utils/network';
import { activeStories, getCached, setCached, userKey } from '../utils/cache';
import { groupStoriesForViewer, ownerIdOf } from '../utils/storyGroups';
import Avatar from '../components/Avatar';
import StoryViewer from '../components/StoryViewer';
import { COLORS } from '../constants/config';
import { useAuth } from '../context/AuthContext';
import { getAppConfig, subscribeAppConfig } from '../config/appConfig';

const { width } = Dimensions.get('window');
const GAP = 10;
const PAD = 16;
const CARD_W = (width - PAD * 2 - GAP) / 2;

// Left column: short → tall → medium (starts small)
const LEFT_RATIOS = [1.08, 1.52, 1.22, 1.48, 1.12, 1.42, 1.18, 1.58];
// Right column: tall → short → medium (starts big) — always contrasts with left
const RIGHT_RATIOS = [1.48, 1.12, 1.55, 1.18, 1.42, 1.08, 1.52, 1.22];

const getHeight = (colIndex, ratios) => CARD_W * ratios[colIndex % ratios.length];

const PromptCard = memo(function PromptCard({ item, onPress, height }) {
  if (!item || !item._id) return null;
  return (
    <TouchableOpacity
      style={[styles.card, { height }]}
      activeOpacity={0.85}
      onPress={onPress}
    >
      <Image
        source={{ uri: item.imageUrl }}
        style={styles.cardImg}
        contentFit="cover"
      />
      <View style={styles.cardInfo}>
        <BlurView intensity={45} tint="dark" style={StyleSheet.absoluteFill} />
        <Text style={styles.cardTitle} numberOfLines={2}>
          {item.title || 'Untitled'}
        </Text>
        <Text style={styles.cardMeta}>
          {item.likes || 0} likes · {item.uses || 0} uses
        </Text>
      </View>
    </TouchableOpacity>
  );
});

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [appConfig, setAppConfig] = useState(getAppConfig());
  useEffect(() => subscribeAppConfig(setAppConfig), []);
  const homeSections = appConfig.screens?.home?.sections || [];
  const sectionVisible = (id) => homeSections.find((section) => section.id === id)?.visible !== false;

  const [prompts, setPrompts] = useState(() => getCached('prompts:All')?.prompts || []);
  const [categories, setCategories] = useState(() => getCached('categories') || ['All']);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(() => !getCached('prompts:All'));
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [stories, setStories] = useState(() => activeStories(getCached(userKey(user?._id, 'stories'))));
  const [adSlides, setAdSlides] = useState(() => getCached('adSlides') || []);
  const reqId = useRef(0);
  const refreshingList = useRef(false);
  const seed = useRef('');

  const bottomPad = 70 + Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 0);

  const fetchStories = useCallback(async () => {
    if (!user?._id) { setStories([]); return; }
    const key = userKey(user._id, 'stories');
    const saved = getCached(key);
    if (saved) setStories(activeStories(saved));
    try {
      const { data } = await api.get('/stories');
      const items = Array.isArray(data?.items) ? data.items : [];
      setCached(key, items);
      setStories(items);
    } catch (_) {
      // Keep Home usable if the Stories service is temporarily unavailable.
    }
  }, [user?._id]);

  const fetchAds = useCallback(async () => {
    try {
      const { data } = await api.get('/banners', { params: { placement: 'stories' } });
      const far = new Date(Date.now() + 864e5).toISOString();
      const slides = (Array.isArray(data) ? data : []).filter((b) => b?.imageUrl).map((b) => ({
        _id: `ad-${b._id}`, isAd: true, imageUrl: b.imageUrl, linkUrl: b.linkUrl, caption: b.title || '', expiresAt: far,
      }));
      setCached('adSlides', slides);
      setAdSlides(slides);
    } catch (_) {}
  }, []);

  useFocusEffect(useCallback(() => {
    fetchStories();
    fetchAds();
  }, [fetchStories, fetchAds]));

  const myId = String(user?._id || '');
  const { ownGroups, otherGroups } = groupStoriesForViewer(stories, myId);
  const [storyViewer, setStoryViewer] = useState(null);
  const openAd = () => setStoryViewer({ ownerId: 'ad', name: 'Sponsored', slides: adSlides, index: 0 });
  const openStory = (group) => setStoryViewer({ ownerId: group.ownerId, name: group.owner?.name, slides: group.slides, index: 0 });

  const fetchCategories = async () => {
    try {
      const { data } = await api.get('/categories');
      const names = (Array.isArray(data) ? data : [])
        .map((c) => (c && c.name ? String(c.name) : null))
        .filter(Boolean);
      const next = ['All', ...Array.from(new Set(names))];
      setCached('categories', next);
      setCategories(next);
    } catch (_) {}
  };

  const fetchPrompts = useCallback(
    async (p = 1, reset = false, term = search) => {
      const id = reset ? ++reqId.current : reqId.current;
      // Search results cache nahi hote, sirf har category ka pehla page.
      const key = p === 1 && !term.trim() ? `prompts:${category}` : null;
      const saved = key ? getCached(key) : null;
      // Har refresh par naya order; agle pages usi order me aate hain.
      const nextSeed = reset ? Math.random().toString(36).slice(2, 10) : seed.current;
      try {
        if (reset) {
          refreshingList.current = true;
          setError('');
          if (saved) {
            setPrompts(saved.prompts);
            setHasMore(1 < saved.pages);
            setPage(1);
          }
          setLoading(!saved);
        } else {
          setLoadingMore(true);
        }
        const { data } = await api.get('/prompts', {
          params: {
            category: category === 'All' ? undefined : category,
            search: term.trim() || undefined,
            page: p,
            limit: 20,
            ...(term.trim() ? {} : { sort: 'random', seed: nextSeed }),
          },
        });
        const list = data && Array.isArray(data.prompts) ? data.prompts : [];
        if (key) setCached(key, { prompts: list, pages: data.pages || 1 });
        if (id !== reqId.current) return;
        if (reset || p === 1) {
          seed.current = nextSeed;
          setPrompts(list);
        } else {
          setPrompts((prev) => {
            const seen = new Set(prev.map((x) => String(x._id)));
            return prev.concat(
              list.filter((x) => x && x._id && !seen.has(String(x._id)))
            );
          });
        }
        setHasMore(p < (data.pages || 1));
        setPage(p);
      } catch (e) {
        if (id === reqId.current) setError(e.message || 'Failed to load');
      } finally {
        setLoadingMore(false);
        if (id === reqId.current) {
          if (reset) refreshingList.current = false;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [category, search]
  );

  // App wapas khulne par list chupchap update hoti hai (sirf jab user pehle page par ho).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && page === 1 && !search.trim()) {
        fetchPrompts(1, true);
        fetchCategories();
      }
    });
    return () => sub.remove();
  }, [page, search, fetchPrompts]);

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    fetchPrompts(1, true);
  }, [category]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchPrompts(1, true);
  }, [fetchPrompts]);

  const onSearch = () => fetchPrompts(1, true);

  const loadMore = useCallback(() => {
    if (!loadingMore && hasMore && !loading && !refreshingList.current) {
      fetchPrompts(page + 1, false);
    }
  }, [loadingMore, hasMore, loading, page, fetchPrompts]);

  useReconnect(() => {
    fetchCategories();
    fetchStories();
    fetchAds();
    if (page === 1 && !search.trim()) fetchPrompts(1, true);
  });

  // Split into independent left / right columns for true staggered masonry
  const { leftCol, rightCol } = useMemo(() => {
    const left = [];
    const right = [];
    prompts.forEach((item, i) => {
      if (i % 2 === 0) left.push(item);
      else right.push(item);
    });
    return { leftCol: left, rightCol: right };
  }, [prompts]);

  const openDetail = useCallback(
    (item) => {
      if (!item?._id) return;
      setCached(`prompt:${item._id}`, item, { persist: false });
      router.push('/detail/' + item._id);
    },
    [router]
  );

  const ListHeader = (
    <View>
      <View style={styles.header}>
        <Text style={styles.logo}>{appConfig.copy?.homeTitle || appConfig.copy?.appName || 'Prompt Foundry'}</Text>
        {user ? (
          <TouchableOpacity onPress={() => router.push('/profile')}>
            <Avatar avatar={user.avatar} name={user.name} size={36} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.loginBtn}
            onPress={() => router.push('/login')}
          >
            <Text style={styles.loginBtnText}>{appConfig.copy?.login || 'Login'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {sectionVisible('stories') && appConfig.features?.stories !== false && (
      <View style={styles.storiesSection}>
        <View style={styles.storiesHeading}>
          <Text style={styles.storiesTitle}>Stories</Text>
          <TouchableOpacity onPress={() => router.push('/stories')}>
            <Text style={styles.seeAllStories}>See all</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storiesRow}>
          <TouchableOpacity style={styles.homeStoryItem} onPress={() => router.push('/stories')} activeOpacity={0.85}>
            <View style={styles.homeStoryRing}>
              <View style={styles.addStoryCircle}><Ionicons name="add" size={25} color={COLORS.primary} /></View>
            </View>
            <Text style={styles.homeStoryLabel} numberOfLines={1}>Add story</Text>
          </TouchableOpacity>
          {ownGroups.map((group, i) => (
            <TouchableOpacity key={group.batchKey} style={styles.homeStoryItem} onPress={() => openStory(group)} activeOpacity={0.85}>
              <View style={[styles.homeStoryRing, styles.homeStoryRingActive]}>
                <Image source={{ uri: group.cover.imageUrl }} style={styles.homeStoryImage} contentFit="cover" />
                {group.slides.length > 1 && <View style={styles.homeStoryBadge}><Text style={styles.homeStoryBadgeText}>{group.slides.length}</Text></View>}
              </View>
              <Text style={styles.homeStoryLabel} numberOfLines={1}>{ownGroups.length > 1 ? `Story ${ownGroups.length - i}` : 'Your story'}</Text>
            </TouchableOpacity>
          ))}
          {adSlides.length > 0 && (
            <TouchableOpacity key="sponsored" style={styles.homeStoryItem} onPress={openAd} activeOpacity={0.85}>
              <View style={[styles.homeStoryRing, styles.homeStoryRingAd]}>
                <Image source={{ uri: adSlides[0].imageUrl }} style={styles.homeStoryImage} contentFit="cover" />
                <View style={styles.adTag}><Text style={styles.adTagText}>Ad</Text></View>
              </View>
              <Text style={styles.homeStoryLabel} numberOfLines={1}>Sponsored</Text>
            </TouchableOpacity>
          )}
          {otherGroups.map((group) => (
            <TouchableOpacity key={group.ownerId} style={styles.homeStoryItem} onPress={() => openStory(group)} activeOpacity={0.85}>
              <View style={[styles.homeStoryRing, group.seen ? styles.homeStoryRingSeen : styles.homeStoryRingActive]}>
                <Image source={{ uri: group.cover.imageUrl }} style={styles.homeStoryImage} contentFit="cover" />
                {group.slides.length > 1 && <View style={styles.homeStoryBadge}><Text style={styles.homeStoryBadgeText}>{group.slides.length}</Text></View>}
              </View>
              <Text style={styles.homeStoryLabel} numberOfLines={1}>{group.owner?.name || 'Creator'}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      )}

      {sectionVisible('search') && (
      <View style={styles.searchBox}>
        <Ionicons name="search" size={18} color={COLORS.muted} />
        <TextInput
          style={styles.searchInput}
          placeholder={appConfig.copy?.searchPlaceholder || "Search prompts..."}
          placeholderTextColor={COLORS.placeholder}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={onSearch}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <TouchableOpacity
            onPress={() => {
              setSearch('');
              fetchPrompts(1, true, '');
            }}
          >
            <Ionicons name="close-circle" size={18} color={COLORS.muted} />
          </TouchableOpacity>
        )}
      </View>
      )}

      {sectionVisible('categories') && (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.catList}
        contentContainerStyle={styles.catContent}
        keyboardShouldPersistTaps="handled"
      >
        {categories.map((item, idx) => (
          <TouchableOpacity
            key={'cat-' + idx + '-' + item}
            onPress={() => setCategory(item)}
            style={[styles.catChip, category === item && styles.catChipActive]}
            activeOpacity={0.7}
          >
            <Text
              style={[styles.catText, category === item && styles.catTextActive]}
              numberOfLines={1}
            >
              {item}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      )}
    </View>
  );

  const MasonryGrid = (
    <View style={styles.masonry}>
      <View style={styles.column}>
        {leftCol.map((item, i) => (
          <PromptCard
            key={item._id ? String(item._id) : 'L' + i}
            item={item}
            height={getHeight(i, LEFT_RATIOS)}
            onPress={() => openDetail(item)}
          />
        ))}
      </View>
      <View style={styles.column}>
        {rightCol.map((item, i) => (
          <PromptCard
            key={item._id ? String(item._id) : 'R' + i}
            item={item}
            height={getHeight(i, RIGHT_RATIOS)}
            onPress={() => openDetail(item)}
          />
        ))}
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <FlatList
        data={[{ key: 'masonry' }]}
        keyExtractor={(item) => item.key}
        contentContainerStyle={[styles.grid, { paddingBottom: bottomPad }]}
        ListHeaderComponent={ListHeader}
        renderItem={() => MasonryGrid}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
        ListEmptyComponent={null}
        ListFooterComponent={
          <View style={{ paddingTop: 16, paddingBottom: 12, alignItems: 'center' }}>
            {loading && prompts.length === 0 ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} size="large" />
            ) : null}
            {!loading && prompts.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Text style={styles.empty}>{error || 'No prompts found'}</Text>
                <TouchableOpacity style={styles.retryBtn} onPress={onRefresh}>
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            {loadingMore ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} />
            ) : null}
            <AdBanner
              placement="home"
              appId="c7097c9d-160e-4926-9988-25e9e9338733"
              apiBase="https://api.crossindie.com"
              category="mobile_app"
              format="card"
              visible
              style={{ marginVertical: 8 }}
            />
          </View>
        }
      />
      <StoryViewer
        viewer={storyViewer}
        setViewer={setStoryViewer}
        myId={myId}
        onClose={(viewed) => { if (viewed.size) setStories((cur) => cur.filter((x) => !viewed.has(String(x._id)) || x.audience === 'public' || ownerIdOf(x) === myId)); }}
        onSlideDeleted={(id) => setStories((cur) => cur.filter((x) => x._id !== id))}
      />
    </View>
  );
}

const styles = StyleSheet.create(themed({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PAD,
    paddingVertical: 12,
  },
  logo: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
  },
  loginBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  loginBtnText: {
    color: COLORS.onPrimary,
    fontWeight: '600',
    fontSize: 13,
  },
  storiesSection: { marginHorizontal: PAD, marginBottom: 14, paddingTop: 4 },
  storiesHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  storiesTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  seeAllStories: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  storiesRow: { gap: 14, paddingRight: 8 },
  homeStoryItem: { width: 68, alignItems: 'center' },
  homeStoryRing: { width: 62, height: 62, borderRadius: 31, padding: 3, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  homeStoryRingActive: { borderWidth: 2.5, borderColor: COLORS.primary },
  homeStoryRingSeen: { borderWidth: 2, borderColor: COLORS.muted },
  homeStoryRingAd: { borderWidth: 2.5, borderColor: '#E1306C' },
  adTag: { position: 'absolute', left: -2, bottom: -4, paddingHorizontal: 6, height: 16, borderRadius: 8, backgroundColor: '#E1306C', borderWidth: 2, borderColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  adTagText: { color: COLORS.onPrimary, fontSize: 9, fontWeight: '800' },
  homeStoryBadge: { position: 'absolute', right: -4, bottom: -4, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: COLORS.primary, borderWidth: 2, borderColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  homeStoryBadgeText: { color: COLORS.onPrimary, fontSize: 10, fontWeight: '800' },
  homeStoryImage: { width: '100%', height: '100%', borderRadius: 28 },
  addStoryCircle: { width: '100%', height: '100%', borderRadius: 28, backgroundColor: COLORS.cardStrong, alignItems: 'center', justifyContent: 'center' },
  homeStoryLabel: { color: COLORS.textSecondary, fontSize: 10, fontWeight: '600', marginTop: 5, maxWidth: 66, textAlign: 'center' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: PAD,
    marginBottom: 12,
    backgroundColor: COLORS.card,
    borderRadius: 24,
    paddingHorizontal: 14,
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 14,
    paddingVertical: 0,
  },
  catList: {
    marginBottom: 12,
    flexGrow: 0,
  },
  catContent: {
    paddingHorizontal: PAD,
    alignItems: 'center',
  },
  catChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    minHeight: 40,
    justifyContent: 'center',
  },
  catChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  catText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },
  catTextActive: {
    color: COLORS.onPrimary,
    fontWeight: '700',
  },
  grid: {
    paddingHorizontal: PAD,
  },
  masonry: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: GAP,
  },
  column: {
    width: CARD_W,
  },
  card: {
    width: CARD_W,
    backgroundColor: COLORS.card,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: GAP,
  },
  cardImg: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.cardStrong,
  },
  cardInfo: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 10,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.15)',
  },
  cardTitle: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  cardMeta: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 2,
  },
  emptyWrap: {
    alignItems: 'center',
    padding: 24,
    marginTop: 40,
  },
  empty: {
    textAlign: 'center',
    color: COLORS.muted,
    lineHeight: 22,
    marginBottom: 16,
  },
  retryBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryText: {
    color: COLORS.onPrimary,
    fontWeight: '600',
  },
}));
