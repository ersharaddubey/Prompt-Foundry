import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Avatar from '../components/Avatar';
import api from '../api/client';
import { COLORS } from '../constants/config';

export default function FriendsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState({ friends: [], incoming: [], sent: [], blocked: [] });
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);

  const fail = (e) => Alert.alert('Error', e.response?.data?.message || e.message);
  const load = useCallback(() => api.get('/friends').then((r) => setData(r.data)).catch(fail), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    let active = true;
    setResults([]);
    if (query.length < 3) return undefined;
    const t = setTimeout(() => {
      api.get('/friends/search', { params: { q: query } })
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
  const add = (u) => run(() => api.post(`/friends/request/${u._id}`));
  const accept = (id) => run(() => api.post(`/friends/${id}/accept`));
  const drop = (id) => run(() => api.delete(`/friends/${id}`));
  const block = (u) => run(() => api.post(`/friends/block/${u._id}`));
  // Remove a friend or reject a request, with the option to block.
  const manage = (item, label) => Alert.alert(item.user.name, 'Blocked people cannot find you or send requests.', [
    { text: 'Cancel', style: 'cancel' },
    { text: label, onPress: () => drop(item.requestId) },
    { text: 'Block', style: 'destructive', onPress: () => block(item.user) },
  ]);

  const button = (label, onPress, plain) => (
    <TouchableOpacity disabled={busy} onPress={onPress} style={[s.btn, plain && s.plain, busy && { opacity: 0.5 }]}>
      <Text style={[s.btnText, plain && { color: COLORS.text }]}>{label}</Text>
    </TouchableOpacity>
  );

  const row = (key, user, actions) => (
    <View key={key} style={s.row}>
      <Avatar avatar={user.avatar} name={user.name} size={44} />
      <View style={{ flex: 1 }}>
        <Text style={s.name} numberOfLines={1}>{user.name}</Text>
        <Text style={s.id} numberOfLines={1}>@{user.profileId}</Text>
      </View>
      {actions}
    </View>
  );

  // What to show next to a search result depends on the existing relation.
  const searchAction = (u) => {
    const same = (x) => x.user._id === u._id;
    const incoming = data.incoming.find(same);
    const sent = data.sent.find(same);
    if (data.friends.some(same)) return <Text style={s.id}>Friends</Text>;
    if (incoming) return button('Accept', () => accept(incoming.requestId));
    if (sent) return button('Cancel', () => drop(sent.requestId), true);
    return button('Add', () => add(u));
  };

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={s.top}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={s.title}>Friends</Text>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
      >
        <TextInput
          style={s.input}
          value={query}
          onChangeText={(v) => setQuery(v.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
          placeholder="Search by Profile ID"
          placeholderTextColor={COLORS.placeholder}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {results.map((u) => row(u._id, u, searchAction(u)))}

        {data.incoming.length > 0 && <Text style={s.head}>Friend requests ({data.incoming.length})</Text>}
        {data.incoming.map((r) => row(r.requestId, r.user, (
          <>
            {button('Accept', () => accept(r.requestId))}
            {button('Reject', () => manage(r, 'Reject'), true)}
          </>
        )))}

        {data.sent.length > 0 && <Text style={s.head}>Sent requests</Text>}
        {data.sent.map((r) => row(r.requestId, r.user, button('Cancel', () => drop(r.requestId), true)))}

        <Text style={s.head}>My friends ({data.friends.length})</Text>
        {data.friends.length === 0 && <Text style={s.id}>Search a Profile ID above to add your first friend.</Text>}
        {data.friends.map((f) => row(f.requestId, f.user, button('Manage', () => manage(f, 'Remove'), true)))}

        {data.blocked?.length > 0 && <Text style={s.head}>Blocked</Text>}
        {data.blocked?.map((r) => row(r.requestId, r.user, button('Unblock', () => drop(r.requestId), true)))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  input: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 12, color: COLORS.text, marginBottom: 12 },
  head: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginTop: 14, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 10, marginBottom: 8 },
  name: { color: COLORS.text, fontWeight: '600' },
  id: { color: COLORS.muted, fontSize: 13 },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  plain: { backgroundColor: COLORS.cardStrong },
  btnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
});
