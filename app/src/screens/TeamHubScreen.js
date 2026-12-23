import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, GLASS } from '../constants/config';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import {
  createTeam,
  requestJoinTeam,
  listMyTeams,
  setActiveTeam,
  leaveTeam,
  approveJoin,
  rejectJoin,
  removeTeamMember,
  transferAdmin,
  loadProgress,
} from '../utils/doorProgress';
import { referralLink, PLAY_URL } from '../utils/referral';
import { shareText } from '../utils/share';
import { getTeamRules } from '../constants/teamRules';
import { CHALLENGE_LANGUAGES, useChallengeLang } from '../utils/challengeLang';
import { getCached, setCached } from '../utils/cache';
import { randomSquadName, cleanSquadName } from '../utils/teamNames';
import BusinessGameMenuCard from '../components/BusinessGameMenuCard';

export default function TeamHubScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tab: tabParam } = useLocalSearchParams();
  const { user } = useAuth();
  const [tab, setTab] = useState(tabParam === 'manage' ? 'manage' : 'hub');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [squadName, setSquadName] = useState(() => randomSquadName());
  const [teams, setTeams] = useState([]);
  const [progress, setProgress] = useState(null);
  const [rulesRead, setRulesRead] = useState(() => !!getCached('teamRulesRead'));
  const [showRules, setShowRules] = useState(false);
  const { lang, choose: chooseLang } = useChallengeLang();
  const rules = getTeamRules(lang);
  const acceptRules = () => { setCached('teamRulesRead', true); setRulesRead(true); setShowRules(false); };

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
      Alert.alert('Squad', e.message);
    } finally {
      setBusy(false);
    }
  };

  const team = progress?.mode === 'team' ? progress.team : null;
  const profileCode = user?.profileId || '';
  const opened = progress?.opened || 0;
  const streak = progress?.streak || 0;
  const freezes = progress?.freezeTokens || 0;
  const memberCount = (team?.members || []).length;

  const playSquad = async (g) => {
    if (busy) return;
    setBusy(true);
    try {
      if (g && !g.isActive) await setActiveTeam(g.id);
      router.push('/doors');
    } catch (e) {
      Alert.alert('Squad', e.message);
    } finally {
      setBusy(false);
    }
  };

  const hasSquad = (teams || []).length > 0 || !!team;

  const shareSquad = (g) => {
    if (!g) return;
    const link = referralLink(profileCode) || PLAY_URL;
    const doors = g.opened ?? opened;
    shareText(
      `Join my Blue Tick squad "${g.name}" 🔥\n` +
      `Code: ${g.code}\n` +
      `${doors}/100 doors · shared progress\n` +
      `Request to join — admin approves.\n${link}`
    ).catch(() => {});
  };
  const shareInvite = () => shareSquad(team);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={22} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Squad</Text>
        {busy ? <ActivityIndicator color={COLORS.primary} style={{ width: 36 }} /> : <View style={{ width: 36 }} />}
      </View>

      <View style={styles.tabs}>
        <TouchableOpacity style={[styles.tab, tab === 'hub' && styles.tabOn]} onPress={() => setTab('hub')} activeOpacity={0.85}>
          <Ionicons name="people" size={16} color={tab === 'hub' ? COLORS.onPrimary : COLORS.muted} />
          <Text style={[styles.tabText, tab === 'hub' && styles.tabTextOn]}>Hub</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'manage' && styles.tabOn]} onPress={() => setTab('manage')} activeOpacity={0.85}>
          <Ionicons name="settings-outline" size={16} color={tab === 'manage' ? COLORS.onPrimary : COLORS.muted} />
          <Text style={[styles.tabText, tab === 'manage' && styles.tabTextOn]}>Manage</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 14 }} showsVerticalScrollIndicator={false}>
        {tab === 'hub' && (
          <>
            <BusinessGameMenuCard onPress={() => router.push('/business-game')} />
            {team ? (
              <View style={styles.heroCard}>
                <Text style={styles.heroName}>{team.name}</Text>
                <Text style={styles.codeValue}>{team.code}</Text>
                <Text style={styles.hint}>Doors {opened} · Streak {streak} · Freeze {freezes} · Members {memberCount}</Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={() => playSquad({ id: team.id, isActive: true })} disabled={busy}>
                  <Ionicons name="play" size={18} color={COLORS.onPrimary} />
                  <Text style={styles.primaryText}>Play · Blue Tick Challenge</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryBtn} onPress={shareInvite}>
                  <Text style={styles.secondaryText}>Invite friends</Text>
                </TouchableOpacity>
              </View>
            ) : hasSquad ? (
              (teams || []).map((g) => (
                <View key={g.id} style={styles.squadRow}>
                  <Text style={styles.squadName}>{g.name}</Text>
                  <TouchableOpacity style={styles.smallBtn} onPress={() => playSquad(g)}>
                    <Text style={styles.smallBtnText}>Play</Text>
                  </TouchableOpacity>
                </View>
              ))
            ) : (
              <>
                <View style={styles.emptyHero}>
                  <Text style={styles.emptyHeroTitle}>Play as a Team</Text>
                  <Text style={styles.emptyHeroSub}>Create or join a squad. Shared doors & progress.</Text>
                </View>
                {!rulesRead ? (
                  <TouchableOpacity style={styles.primaryBtn} onPress={acceptRules}>
                    <Text style={styles.primaryText}>Maine rules padh liye</Text>
                  </TouchableOpacity>
                ) : (
                  <>
                    <TextInput style={styles.nameInput} placeholder="Squad name" placeholderTextColor={COLORS.placeholder} value={squadName} onChangeText={(t) => setSquadName(t.slice(0, 30))} />
                    <TouchableOpacity style={styles.primaryBtn} disabled={busy || cleanSquadName(squadName).length < 2} onPress={() => run(() => createTeam(cleanSquadName(squadName)), 'Squad created')}>
                      <Text style={styles.primaryText}>Create Squad</Text>
                    </TouchableOpacity>
                    <TextInput style={styles.nameInput} placeholder="SQUAD CODE" placeholderTextColor={COLORS.placeholder} autoCapitalize="characters" value={code} onChangeText={setCode} />
                    <TouchableOpacity style={styles.secondaryBtn} disabled={busy || code.trim().length < 4} onPress={() => run(() => requestJoinTeam(code.trim()), 'Request sent')}>
                      <Text style={styles.secondaryText}>Join Squad</Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
          </>
        )}
        {tab === 'manage' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Manage</Text>
            <Text style={styles.hint}>Use main branch TeamHub manage UI if you need full admin tools — this screen prioritizes Business Game entry.</Text>
            {(teams || []).map((g) => (
              <View key={g.id} style={styles.squadRow}>
                <Text style={styles.squadName}>{g.name} · {g.code}</Text>
                <TouchableOpacity onPress={() => run(() => leaveTeam(g.id), 'Left squad')}>
                  <Text style={{ color: COLORS.danger }}>Leave</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10 },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  tabs: { flexDirection: 'row', marginHorizontal: 16, gap: 8, marginBottom: 4 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  tabOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { color: COLORS.muted, fontWeight: '600', fontSize: 13 },
  tabTextOn: { color: COLORS.onPrimary },
  card: { backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, padding: 14 },
  sectionTitle: { color: COLORS.text, fontWeight: '700', fontSize: 15 },
  heroCard: { backgroundColor: COLORS.cardStrong, borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: COLORS.border },
  heroName: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  codeValue: { color: COLORS.primary, fontSize: 18, fontWeight: '700', letterSpacing: 2 },
  hint: { color: COLORS.muted, fontSize: 12 },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14 },
  primaryText: { color: COLORS.onPrimary, fontWeight: '700' },
  secondaryBtn: { alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingVertical: 12, borderWidth: 1, borderColor: COLORS.border },
  secondaryText: { color: COLORS.primary, fontWeight: '600' },
  emptyHero: { alignItems: 'center', paddingVertical: 12, gap: 6 },
  emptyHeroTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  emptyHeroSub: { color: COLORS.muted, textAlign: 'center', fontSize: 13 },
  nameInput: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: COLORS.text },
  squadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.border },
  squadName: { color: COLORS.text, fontWeight: '600', flex: 1 },
  smallBtn: { backgroundColor: COLORS.primary, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  smallBtnText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 12 },
});
