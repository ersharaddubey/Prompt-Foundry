import { themed } from '../utils/themed';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Avatar from '../components/Avatar';
import api from '../api/client';
import { getCached, setCached, userKey } from '../utils/cache';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import AdSlot from '../components/AdSlot';

const EMPTY = { counts: { followers: 0, following: 0 }, followers: [], following: [], blocked: [] };
const TAB_KEYS = ['followers', 'following', 'find'];

export default function FollowScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [tab, setTab] = useState(TAB_KEYS.includes(params.tab) ? params.tab : 'followers');
  const { user } = useAuth();
  const [data, setData] = useState(() => ({ ...EMPTY, ...getCached(userKey(user?._id, 'follow')) }));
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(() => getCached(userKey(user?._id, 'follow:users')) || { users: [], total: 0, page: 0, hasMore: true });
  const loadingAll = useRef(0);
  const [loadError, setLoadError] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);

  // Follow/unfollow state is per user and optimistic, so one slow request never blocks the other buttons.
  const [local, setLocal] = useState({});
  const [pending, setPending] = useState({});
  const lastAlert = useRef(0);
  const reloadTimer = useRef(null);
  const queue = useRef({ jobs: [], running: 0 });

  const fail = (e) => {
    // Many failures at once show a single alert.
    if (Date.now() - lastAlert.current < 4000) return;
    lastAlert.current = Date.now();
    Alert.alert('Error', e.response?.data?.message || e.message);
  };
  const load = useCallback(() => api.get('/follow').then((r) => {
    setData({ ...EMPTY, ...r.data });
    setLoadError('');
    setCached(userKey(user?._id, 'follow'), r.data);
  }).catch((e) => setLoadError(e.response?.data?.message || e.message)), [user?._id]);
  const loadUsers = useCallback(async (page) => {
    if (page > 1 && loadingAll.current) return;
    // Page 1 (refresh or filter change) replaces any request still in flight.
    const id = page === 1 ? Date.now() : -1;
    loadingAll.current = id;
    try {
      const { data: r } = await api.get('/follow/users', { params: { page, active: activeOnly ? 1 : 0 } });
      if (loadingAll.current !== id) return;
      if (page === 1 && !activeOnly) setCached(userKey(user?._id, 'follow:users'), { users: r.users, total: r.total, page, hasMore: r.hasMore });
      setAll((prev) => {
        const old = page === 1 ? [] : prev.users;
        const seen = new Set(old.map((u) => u._id));
        return { users: [...old, ...r.users.filter((u) => !seen.has(u._id))], total: r.total, page, hasMore: r.hasMore };
      });
    } catch (e) {
      if (loadingAll.current === id) fail(e);
    } finally {
      if (loadingAll.current === id) loadingAll.current = 0;
    }
  }, [activeOnly, user?._id]);
  useFocusEffect(useCallback(() => { load(); loadUsers(1); }, [load, loadUsers]));

  useEffect(() => {
    let active = true;
    setResults([]);
    if (query.length < 3) return undefined;
    const t = setTimeout(() => {
      api.get('/follow/search', { params: { q: query } })
        .then((r) => { if (active) setResults(r.data); })
        .catch(() => {});
    }, 350);
    return () => { active = false; clearTimeout(t); };
  }, [query]);

  const run = async (request) => {
    setBusy(true);
    try { await request(); } catch (e) { fail(e); }
    await load();
    setBusy(false);
  };

  // At most 3 requests at once, so tapping Follow on many users does not flood the server.
  const pump = () => {
    const q = queue.current;
    while (q.running < 3 && q.jobs.length) {
      const job = q.jobs.shift();
      q.running += 1;
      job().finally(() => { q.running -= 1; pump(); });
    }
  };
  const scheduleReload = () => {
    clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(async () => {
      const q = queue.current;
      if (q.running || q.jobs.length) return scheduleReload();
      await load();
      setLocal({});
    }, 900);
  };
  const send = async (u, want) => {
    const call = () => (want ? api.post(`/follow/${u._id}`) : api.delete(`/follow/${u._id}`));
    try {
      try { await call(); } catch (e) { if (e.response) throw e; await call(); } // one retry on network errors
    } catch (e) {
      setLocal((p) => { const n = { ...p }; delete n[u._id]; return n; });
      fail(e);
    } finally {
      setPending((p) => { const n = { ...p }; delete n[u._id]; return n; });
      scheduleReload();
    }
  };
  const setFollow = (u, want) => {
    if (pending[u._id]) return;
    setPending((p) => ({ ...p, [u._id]: true }));
    setLocal((p) => ({ ...p, [u._id]: want }));
    queue.current.jobs.push(() => send(u, want));
    pump();
  };
  useEffect(() => () => clearTimeout(reloadTimer.current), []);
  const follow = (u) => setFollow(u, true);
  const unfollow = (u) => setFollow(u, false);
  const removeFollower = (u) => run(() => api.delete(`/follow/followers/${u._id}`));
  const block = (u) => run(async () => { await api.post(`/follow/block/${u._id}`); await loadUsers(1); });
  const unblock = (requestId) => run(async () => { await api.delete(`/follow/block/${requestId}`); await loadUsers(1); });

  const confirmUnfollow = (u) => Alert.alert(`Unfollow ${u.name}?`, 'Their Stories will no longer show up for you.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Unfollow', style: 'destructive', onPress: () => unfollow(u) },
  ]);
  const manage = (u, extra) => Alert.alert(u.name, 'Blocked people cannot find or follow you.', [
    { text: 'Cancel', style: 'cancel' },
    ...(extra ? [extra] : []),
    { text: 'Block', style: 'destructive', onPress: () => block(u) },
  ]);

  const followingSet = new Set(data.following.map((f) => String(f.user._id)));
  const isFollowing = (u, fallback) => {
    const id = String(u._id);
    if (id in local) return local[id];
    return followingSet.has(id) || !!fallback || !!u.isFollowing;
  };

  const button = (label, onPress, plain, off) => (
    <TouchableOpacity disabled={busy || off} onPress={onPress} style={[s.btn, plain && s.plain, (busy || off) && { opacity: 0.5 }]}>
      <Text style={[s.btnText, plain && { color: COLORS.text }]}>{label}</Text>
    </TouchableOpacity>
  );
  const more = (onPress) => (
    <TouchableOpacity disabled={busy} onPress={onPress} hitSlop={8} style={s.more} accessibilityLabel="More options">
      <Ionicons name="ellipsis-horizontal" size={18} color={COLORS.muted} />
    </TouchableOpacity>
  );

  const row = (key, user, actions) => (
    <View key={key} style={s.row}>
      <Avatar avatar={user.avatar} name={user.name} size={44} />
      <View style={{ flex: 1 }}>
        <Text style={s.name} numberOfLines={1}>{user.name}</Text>
        <Text style={s.id} numberOfLines={1}>{user.profileId ? `@${user.profileId}` : ''}{user.followers !== undefined ? ` · ${user.followers} followers` : ''}{user.level ? ` · Level ${user.level} · ${user.doors} doors` : ''}</Text>
      </View>
      {actions}
    </View>
  );

  const tabs = [
    { key: 'followers', label: `Followers ${data.counts.followers}` },
    { key: 'following', label: `Following ${data.counts.following}` },
    { key: 'find', label: `All users ${all.total}` },
  ];

  let items = [];
  if (tab === 'followers') {
    items = data.followers.map((f) => row(f.user._id, f.user, (
      <>
        {isFollowing(f.user, f.iFollow)
          ? button('Following', () => confirmUnfollow(f.user), true, pending[f.user._id])
          : button('Follow back', () => follow(f.user), false, pending[f.user._id])}
        {more(() => manage(f.user, { text: 'Remove follower', onPress: () => removeFollower(f.user) }))}
      </>
    )));
  } else if (tab === 'following') {
    items = data.following.map((f) => row(f.user._id, f.user, (
      <>
        {isFollowing(f.user, true)
          ? button('Following', () => confirmUnfollow(f.user), true, pending[f.user._id])
          : button('Follow', () => follow(f.user), false, pending[f.user._id])}
        {more(() => manage(f.user))}
      </>
    )));
  } else {
    items = (query.length >= 3 ? results : all.users).map((u) => row(u._id, u, isFollowing(u)
      ? button('Following', () => confirmUnfollow(u), true, pending[u._id])
      : button('Follow', () => follow(u), false, pending[u._id])));
  }

  const emptyText = {
    followers: 'No followers yet. Share your Profile ID.',
    following: 'You are not following anyone yet. Follow people from the All users tab.',
    find: 'No user found.',
  }[tab];
  const shownEmpty = loadError && tab !== 'find' ? `Could not load: ${loadError}. Pull down to retry.` : emptyText;

  const header = tab === 'find' ? (
    <View>
    <TextInput
      style={s.input}
      value={query}
      onChangeText={(v) => setQuery(v.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
      placeholder="Search by Profile ID"
      placeholderTextColor={COLORS.placeholder}
      autoCapitalize="none"
      autoCorrect={false}
    />
    {query.length < 3 && (
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {[[false, 'All'], [true, 'Active (7 days)']].map(([value, label]) => (
          <TouchableOpacity
            key={label}
            onPress={() => { if (value !== activeOnly) { setAll({ users: [], total: 0, page: 0, hasMore: true }); setActiveOnly(value); } }}
            style={[s.tab, activeOnly === value && s.tabOn]}
          >
            <Text style={[s.tabText, activeOnly === value && s.tabTextOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    )}
    </View>
  ) : null;

  const footer = tab === 'find' && data.blocked.length > 0 ? (
    <View>
      <Text style={s.head}>Blocked</Text>
      {data.blocked.map((r) => row(r.requestId, r.user, button('Unblock', () => unblock(r.requestId), true)))}
    </View>
  ) : null;

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={s.top}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={s.title}>Followers & Following</Text>
      </View>

      <View style={s.tabs}>
        {tabs.map((t) => (
          <TouchableOpacity key={t.key} onPress={() => setTab(t.key)} style={[s.tab, tab === t.key && s.tabOn]} activeOpacity={0.8}>
            <Text style={[s.tabText, tab === t.key && s.tabTextOn]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={items}
        renderItem={({ item }) => item}
        keyExtractor={(item) => String(item.key)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => { load(); loadUsers(1); }} />}
        onEndReachedThreshold={0.4}
        onEndReached={() => { if (tab === 'find' && query.length < 3 && all.page && all.hasMore) loadUsers(all.page + 1); }}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={s.empty}>{shownEmpty}</Text>}
        ListFooterComponent={<>{footer}<AdSlot placement="follow" /></>}
      />
    </View>
  );
}

const s = StyleSheet.create(themed({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 999, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  tabOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { color: COLORS.text, fontWeight: '600', fontSize: 13 },
  tabTextOn: { color: COLORS.onPrimary },
  input: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, color: COLORS.text, marginBottom: 12 },
  head: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginTop: 14, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 10, marginBottom: 8 },
  name: { color: COLORS.text, fontWeight: '600' },
  id: { color: COLORS.muted, fontSize: 13 },
  empty: { color: COLORS.muted, fontSize: 14, textAlign: 'center', marginTop: 40, paddingHorizontal: 24 },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  plain: { backgroundColor: COLORS.cardStrong },
  btnText: { color: COLORS.onPrimary, fontWeight: '600', fontSize: 13 },
  more: { padding: 6 },
}));
