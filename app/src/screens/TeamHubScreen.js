import React, { useCallback, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, TextInput, Alert, ScrollView, Share, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, GLASS } from '../constants/config';
import { useAuth } from '../context/AuthContext';
import {
  createTeam, requestJoinTeam, listMyTeams, setActiveTeam, leaveTeam,
  approveJoin, rejectJoin, removeTeamMember, transferAdmin, loadProgress,
} from '../utils/doorProgress';
import { referralLink, PLAY_URL } from '../utils/referral';

export default function TeamHubScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tab: tabParam } = useLocalSearchParams();
  const { user } = useAuth();
  const [tab, setTab] = useState(tabParam === 'group' ? 'group' : 'team');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [teams, setTeams] = useState([]);
  const [progress, setProgress] = useState(null);

  const reload = useCallback(async () => {
    if (!user?._id) return;
    try {
      const [list, prog] = await Promise.all([listMyTeams(), loadProgress()]);
      setTeams(list?.teams || []);
      setProgress(prog);
    } catch (_) {}
  }, [user?._id]);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const run = async (fn, okMsg) => {
    if (busy) return;
    setBusy(true);
    try {
      const data = await fn();
      if (okMsg) Alert.alert('Done', okMsg);
      await reload();
      return data;
    } catch (e) {
      Alert.alert('Team', e.message);
    } finally {
      setBusy(false);
    }
  };

  const team = progress?.mode === 'team' ? progress.team : null;
  const name = user?.name || 'Player';
  const profileCode = user?.profileId || '';

  const shareInvite = () => {
    if (!team) return;
    const link = referralLink(profileCode) || PLAY_URL;
    Share.share({
      message:
        `👥 Join my Blue Tick team "${team.name}"!\n` +
        `Code: ${team.code}\n` +
        `${progress?.opened || 0}/100 doors · shared progress\n` +
        `Request to join — admin approves.\n${link}`,
    }).catch(() => {});
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Team & Group</Text>
        {busy ? <ActivityIndicator color={COLORS.primary} /> : <View style={{ width: 24 }} />}
      </View>

      <View style={styles.tabs}>
        <TouchableOpacity style={[styles.tab, tab === 'team' && styles.tabOn]} onPress={() => setTab('team')}>
          <Text style={[styles.tabText, tab === 'team' && styles.tabTextOn]}>Play as a Team</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'group' && styles.tabOn]} onPress={() => setTab('group')}>
          <Text style={[styles.tabText, tab === 'group' && styles.tabTextOn]}>Groups</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}>
        {tab === 'team' && (
          <>
            {team ? (
              <View style={styles.card}>
                <Text style={styles.cardLabel}>TEAM CARD</Text>
                <Text style={styles.cardName}>{team.name}</Text>
                <Text style={styles.cardCode}>{team.code}</Text>
                <Text style={styles.cardMeta}>
                  {progress?.opened || 0}/100 doors · 🔥 {progress?.streak || 0} · 🛡️ {progress?.freezeTokens || 0}
                </Text>
                <Text style={styles.cardRoster}>
                  {(team.members || []).map((m) => m.name).join(' · ')}
                </Text>
                <Text style={styles.hint}>
                  Shared progress · rewards to whole team · leave = you start at 0
                </Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={shareInvite}>
                  <Ionicons name="share-social" size={18} color="#fff" />
                  <Text style={styles.primaryText}>Invite & share on social</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => router.push('/doors')}>
                  <Text style={styles.secondaryText}>Open Blue Tick game</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.cardLabel}>CREATE OR REQUEST JOIN</Text>
                <Text style={styles.hint}>
                  Create a team card to invite friends. Or enter a code to request join — admin must approve.
                </Text>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  disabled={busy}
                  onPress={() => run(() => createTeam(`${name}'s squad`), 'Team created. Share the code!')}
                >
                  <Text style={styles.primaryText}>Create team</Text>
                </TouchableOpacity>
                <View style={styles.row}>
                  <TextInput
                    style={styles.input}
                    placeholder="Team code"
                    placeholderTextColor={COLORS.muted}
                    autoCapitalize="characters"
                    value={code}
                    onChangeText={setCode}
                  />
                  <TouchableOpacity
                    style={styles.joinBtn}
                    disabled={busy || code.trim().length < 4}
                    onPress={() => run(() => requestJoinTeam(code.trim()), 'Request sent. Wait for admin.')}
                  >
                    <Text style={styles.primaryText}>Request</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {team?.isAdmin && (team.joinRequests || []).length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardLabel}>JOIN REQUESTS</Text>
                {(team.joinRequests || []).map((r) => (
                  <View key={r.id} style={styles.reqRow}>
                    <Text style={styles.reqName}>{r.name}</Text>
                    <TouchableOpacity onPress={() => run(() => approveJoin(r.id), 'Approved')}>
                      <Text style={{ color: '#4CC38A', fontWeight: '800' }}>Add</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => run(() => rejectJoin(r.id))}>
                      <Text style={{ color: '#F87171', fontWeight: '800' }}>No</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </>
        )}

        {tab === 'group' && (
          <>
            <Text style={styles.section}>Your groups (multi OK · active = Blue Tick progress)</Text>
            {(teams || []).length === 0 ? (
              <Text style={styles.hint}>No groups yet. Create one under Play as a Team.</Text>
            ) : (
              teams.map((g) => (
                <View key={g.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardName}>{g.name}</Text>
                    {g.isActive && <Text style={styles.pill}>ACTIVE</Text>}
                  </View>
                  <Text style={styles.cardMeta}>
                    Code {g.code} · {g.opened}/100 · 🔥 {g.streak} · strikes {g.strikes}
                    {g.isAdmin ? ' · Admin' : ''}
                  </Text>
                  {!g.isActive && (
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      onPress={() => run(() => setActiveTeam(g.id), 'This group is now active for Blue Tick.')}
                    >
                      <Text style={styles.secondaryText}>Set as active</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )}

            {team && (
              <View style={styles.card}>
                <Text style={styles.cardLabel}>{team.isAdmin ? 'ADMIN' : 'TEAM RULES'}</Text>
                <Text style={styles.hint}>
                  {team.isAdmin
                    ? '• Members need 3 strikes (inactive hard misses) before you can remove them.\n• You cannot remove yourself — use Leave team.\n• Transfer admin anytime if needed.'
                    : '• Admin can remove any member after 3 strikes.\n• You can remove the admin only after they have 3 strikes.\n• Admin cannot remove themselves — they must Leave.'}
                </Text>
                {(team.members || []).map((m) => {
                  const isSelf = m.id === String(user?._id);
                  const isAdminMember = m.id === String(team.ownerId || '');
                  const canRemove =
                    !isSelf &&
                    (m.strikes || 0) >= 3 &&
                    (team.isAdmin || isAdminMember); // admin removes anyone; members can remove admin only
                  const canTransfer = team.isAdmin && !isSelf;
                  return (
                    <View key={m.id} style={styles.reqRow}>
                      <Text style={styles.reqName}>
                        {m.name} · ⚠ {m.strikes || 0}
                        {m.isActive ? ' · active' : ''}
                        {isAdminMember ? ' · Admin' : ''}
                      </Text>
                      {canRemove && (
                        <TouchableOpacity onPress={() => run(() => removeTeamMember(m.id), 'Removed')}>
                          <Text style={{ color: '#F87171', fontWeight: '800' }}>Remove</Text>
                        </TouchableOpacity>
                      )}
                      {canTransfer && (
                        <TouchableOpacity onPress={() => run(() => transferAdmin(m.id), 'Admin transferred')}>
                          <Text style={{ color: COLORS.primary, fontWeight: '800' }}>Make admin</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>
            )}

            {team && (
              <TouchableOpacity
                style={[styles.secondaryBtn, { borderColor: '#F87171' }]}
                onPress={() =>
                  Alert.alert('Leave team?', 'You restart Blue Tick at zero. Team keeps its progress.', [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Leave',
                      style: 'destructive',
                      onPress: () => run(() => leaveTeam(), 'Left team. Solo from zero.'),
                    },
                  ])
                }
              >
                <Text style={{ color: '#F87171', fontWeight: '800' }}>Leave active team</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  title: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  tabs: { flexDirection: 'row', margin: 12, gap: 8 },
  tab: {
    flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center',
  },
  tabOn: { backgroundColor: 'rgba(99,102,241,0.2)', borderColor: '#6366F1' },
  tabText: { color: COLORS.muted, fontWeight: '700', fontSize: 13 },
  tabTextOn: { color: '#A5B4FC' },
  card: { ...GLASS, padding: 14, gap: 10, borderRadius: 16 },
  cardLabel: { color: '#A5B4FC', fontWeight: '800', fontSize: 11, letterSpacing: 1 },
  cardName: { color: COLORS.text, fontWeight: '900', fontSize: 18 },
  cardCode: { color: COLORS.text, fontWeight: '900', fontSize: 24, letterSpacing: 3 },
  cardMeta: { color: COLORS.muted, fontWeight: '700', fontSize: 12 },
  cardRoster: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 18 },
  hint: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  section: { color: COLORS.muted, fontWeight: '700', fontSize: 12 },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#6366F1', borderRadius: 12, paddingVertical: 12,
  },
  primaryText: { color: '#fff', fontWeight: '800' },
  secondaryBtn: {
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingVertical: 12, alignItems: 'center',
  },
  secondaryText: { color: COLORS.primary, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: {
    flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 10, color: COLORS.text, fontWeight: '700',
  },
  joinBtn: {
    backgroundColor: '#6366F1', borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center',
  },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  reqName: { flex: 1, color: COLORS.text, fontWeight: '700' },
  pill: {
    color: '#818CF8', fontWeight: '900', fontSize: 10, backgroundColor: 'rgba(99,102,241,0.25)',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden',
  },
});
