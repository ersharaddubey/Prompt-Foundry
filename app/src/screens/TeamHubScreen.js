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
  // Rules pehle: user ne rules padh liye (persisted) tabhi Create/Join dikhega.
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

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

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
  const name = user?.name || 'Player';
  const profileCode = user?.profileId || '';
  const opened = progress?.opened || 0;
  const streak = progress?.streak || 0;
  const freezes = progress?.freezeTokens || 0;
  const memberCount = (team?.members || []).length;

  // Play: squad ko active karo (agar nahi hai) aur Blue Tick Challenge kholo — wahan play squad ke hisaab se chalega.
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

  // Kisi bhi squad ko share karo (naam + code). Creator ka naam kabhi share nahi hota.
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

  const rulesCard = (
    <View style={styles.card}>
      <View style={styles.sectionHead}>
        <Ionicons name="book-outline" size={18} color={COLORS.primary} />
        <Text style={styles.sectionTitle}>Team & Blue Tick rules</Text>
      </View>
      <View style={styles.langRow}>
        {CHALLENGE_LANGUAGES.map((l) => (
          <TouchableOpacity
            key={l.code}
            style={[styles.langChip, lang === l.code && styles.langChipOn]}
            onPress={() => chooseLang(l.code)}
          >
            <Text style={[styles.langChipText, lang === l.code && { color: COLORS.onPrimary }]}>{l.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {rules.map((r, i) => (
        <Text key={i} style={styles.ruleText}>{`${i + 1}. ${r}`}</Text>
      ))}
    </View>
  );

  const squadsCard = (teams || []).length > 0 && (
    <View style={styles.card}>
      <View style={styles.sectionHead}>
        <Ionicons name="layers-outline" size={18} color={COLORS.primary} />
        <Text style={styles.sectionTitle}>Your squads</Text>
        <Text style={styles.sectionCount}>{teams.length}</Text>
      </View>
      {teams.map((g) => (
        <View key={g.id} style={[styles.squadRow, g.isActive && styles.squadRowActive]}>
          <View style={styles.squadBadge}>
            <Text style={styles.squadBadgeText}>{(g.name || '?').trim().charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.squadName} numberOfLines={1}>{g.name}</Text>
              {g.isActive && (
                <View style={styles.activePill}>
                  <Text style={styles.activePillText}>ACTIVE</Text>
                </View>
              )}
            </View>
            <Text style={styles.squadMeta}>
              {g.code} · {g.opened}/100 · 🔥 {g.streak}
              {g.isAdmin ? ' · Admin' : ''}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.shareIconBtn}
            onPress={() => shareSquad(g)}
            accessibilityLabel={`Share ${g.name}`}
            hitSlop={8}
          >
            <Ionicons name="share-social-outline" size={18} color={COLORS.primary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.smallBtn} onPress={() => playSquad(g)} disabled={busy}>
            <Ionicons name="play" size={12} color={COLORS.onPrimary} />
            <Text style={styles.smallBtnText}>Play</Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={22} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Squad</Text>
        {busy ? (
          <ActivityIndicator color={COLORS.primary} style={{ width: 36 }} />
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, tab === 'hub' && styles.tabOn]}
          onPress={() => setTab('hub')}
          activeOpacity={0.85}
        >
          <Ionicons
            name="people"
            size={16}
            color={tab === 'hub' ? COLORS.onPrimary : COLORS.muted}
          />
          <Text style={[styles.tabText, tab === 'hub' && styles.tabTextOn]}>Hub</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'manage' && styles.tabOn]}
          onPress={() => setTab('manage')}
          activeOpacity={0.85}
        >
          <Ionicons
            name="settings-outline"
            size={16}
            color={tab === 'manage' ? COLORS.onPrimary : COLORS.muted}
          />
          <Text style={[styles.tabText, tab === 'manage' && styles.tabTextOn]}>Manage</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 28,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* ================= HUB TAB ================= */}
        {tab === 'hub' && (
          <>
            {/* Active squad card */}
            {team ? (
              <View style={styles.heroCard}>
                <View style={styles.heroTop}>
                  <View style={styles.heroBadge}>
                    <Ionicons name="shield-checkmark" size={14} color={COLORS.onPrimary} />
                    <Text style={styles.heroBadgeText}>ACTIVE SQUAD</Text>
                  </View>
                  {team.isAdmin && (
                    <View style={styles.adminPill}>
                      <Text style={styles.adminPillText}>Admin</Text>
                    </View>
                  )}
                </View>

                <Text style={styles.heroName}>{team.name}</Text>

                <View style={styles.codeRow}>
                  <Text style={styles.codeLabel}>CODE</Text>
                  <Text style={styles.codeValue}>{team.code}</Text>
                </View>

                {/* Stats */}
                <View style={styles.statsRow}>
                  <View style={styles.stat}>
                    <Text style={styles.statNum}>{opened}</Text>
                    <Text style={styles.statLabel}>Doors</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.stat}>
                    <Text style={styles.statNum}>🔥 {streak}</Text>
                    <Text style={styles.statLabel}>Streak</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.stat}>
                    <Text style={styles.statNum}>🛡️ {freezes}</Text>
                    <Text style={styles.statLabel}>Freeze</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.stat}>
                    <Text style={styles.statNum}>{memberCount}</Text>
                    <Text style={styles.statLabel}>Members</Text>
                  </View>
                </View>

                {/* Members preview */}
                {(team.members || []).length > 0 && (
                  <View style={styles.memberPreview}>
                    {(team.members || []).slice(0, 6).map((m, i) => (
                      <View key={m.id || i} style={[styles.avatarWrap, { marginLeft: i === 0 ? 0 : -8 }]}>
                        <Avatar name={m.name} size={32} />
                      </View>
                    ))}
                    {memberCount > 6 && (
                      <Text style={styles.moreMembers}>+{memberCount - 6}</Text>
                    )}
                  </View>
                )}

                <Text style={styles.hint}>
                  Shared progress · rewards go to everyone · leave = you restart at 0
                </Text>

                <TouchableOpacity style={styles.primaryBtn} onPress={() => playSquad(team ? { id: team.id, isActive: true } : null)} activeOpacity={0.9} disabled={busy}>
                  <Ionicons name="play" size={18} color={COLORS.onPrimary} />
                  <Text style={styles.primaryText}>Play · Blue Tick Challenge</Text>
                </TouchableOpacity>

                <TouchableOpacity style={[styles.secondaryBtn, { flexDirection: 'row', justifyContent: 'center', gap: 8 }]} onPress={shareInvite} activeOpacity={0.9}>
                  <Ionicons name="share-social-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.secondaryText}>Invite friends</Text>
                </TouchableOpacity>
              </View>
            ) : hasSquad ? (
              /* Squad bana/join ho chuka hai: bas wahi dikhao (Create/Join nahi) */
              <>{squadsCard}</>
            ) : (
              /* Koi squad nahi: Rules pehle -> phir Create / Join */
              <>
                {/* Hero empty state */}
                <View style={styles.emptyHero}>
                  <View style={styles.emptyIconWrap}>
                    <Ionicons name="people" size={36} color={COLORS.primary} />
                  </View>
                  <Text style={styles.emptyHeroTitle}>Play as a Team</Text>
                  <Text style={styles.emptyHeroSub}>
                    Create your own squad or join a friend's. Shared doors, streak & progress.
                  </Text>
                </View>

                {!rulesRead ? (
                  <>
                    {rulesCard}
                    <TouchableOpacity style={styles.primaryBtn} onPress={acceptRules} activeOpacity={0.9}>
                      <Ionicons name="checkmark-circle-outline" size={18} color={COLORS.onPrimary} />
                      <Text style={styles.primaryText}>Maine rules padh liye · I've read the rules</Text>
                    </TouchableOpacity>
                    <Text style={styles.hint}>
                      Rules padhne ke baad Create Squad aur Join Squad ka option khulega.
                    </Text>
                  </>
                ) : (
                  <>
                    <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowRules((v) => !v)}>
                      <Text style={styles.secondaryText}>{showRules ? 'Hide rules' : '📖 Read rules again'}</Text>
                    </TouchableOpacity>
                    {showRules && rulesCard}

                {/* Two big action cards */}
                    <View style={styles.actionCards}>
                      {/* CREATE */}
                      <View style={styles.createCard}>
                        <View style={styles.createIconCircle}>
                          <Ionicons name="add" size={28} color={COLORS.onPrimary} />
                        </View>
                        <Text style={styles.createTitle}>Create Squad</Text>
                        <Text style={styles.createSub}>
                          Naam khud rakho ya random Gen-Z naam lo. Aapka asli naam group me nahi dikhega.
                        </Text>

                        <View style={styles.nameRow}>
                          <TextInput
                            style={styles.nameInput}
                            placeholder="Squad name"
                            placeholderTextColor={COLORS.placeholder}
                            value={squadName}
                            onChangeText={(t) => setSquadName(t.slice(0, 30))}
                            maxLength={30}
                            autoCorrect={false}
                          />
                          <TouchableOpacity
                            style={styles.diceBtn}
                            onPress={() => setSquadName(randomSquadName())}
                            accessibilityLabel="Random squad name"
                            hitSlop={8}
                          >
                            <Ionicons name="dice-outline" size={22} color={COLORS.primary} />
                          </TouchableOpacity>
                        </View>
                        <Text style={styles.nameHint}>{cleanSquadName(squadName).length}/30 · 🎲 se random naam</Text>

                        <TouchableOpacity
                          style={[styles.createCta, (busy || cleanSquadName(squadName).length < 2) && { opacity: 0.5 }]}
                          disabled={busy || cleanSquadName(squadName).length < 2}
                          onPress={() =>
                            run(async () => {
                              const data = await createTeam(cleanSquadName(squadName));
                              setSquadName(randomSquadName());
                              return data;
                            }, 'Squad created. Share the code!')
                          }
                          activeOpacity={0.9}
                        >
                          <Text style={styles.createCtaText}>Create</Text>
                          <Ionicons name="arrow-forward" size={16} color={COLORS.onPrimary} />
                        </TouchableOpacity>
                      </View>

                      {/* JOIN */}
                      <View style={styles.joinCard}>
                        <View style={styles.joinHeader}>
                          <View style={styles.joinIconCircle}>
                            <Ionicons name="enter-outline" size={22} color={COLORS.primary} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.joinTitle}>Join Squad</Text>
                            <Text style={styles.joinSub}>
                              Enter the code someone shared with you
                            </Text>
                          </View>
                        </View>
    
                        <View style={styles.joinInputRow}>
                          <TextInput
                            style={styles.joinInput}
                            placeholder="SQUAD CODE"
                            placeholderTextColor={COLORS.placeholder}
                            autoCapitalize="characters"
                            autoCorrect={false}
                            value={code}
                            onChangeText={setCode}
                            maxLength={8}
                          />
                          <TouchableOpacity
                            style={[
                              styles.joinCta,
                              (busy || code.trim().length < 4) && styles.joinCtaDisabled,
                            ]}
                            disabled={busy || code.trim().length < 4}
                            onPress={() =>
                              run(
                                () => requestJoinTeam(code.trim()),
                                'Request sent. Admin will approve.'
                              )
                            }
                            activeOpacity={0.9}
                          >
                            <Text style={styles.joinCtaText}>Join</Text>
                          </TouchableOpacity>
                        </View>
    
                        <Text style={styles.joinNote}>
                          Admin approval required · Request stays pending until accepted
                        </Text>
                      </View>
                    </View>
                      </>
                )}
              </>
            )}

            {/* Rules (always reachable) */}
            {(team || hasSquad) && (
              <>
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowRules((v) => !v)}>
                  <Text style={styles.secondaryText}>{showRules ? 'Hide rules' : '📖 Team & Blue Tick rules'}</Text>
                </TouchableOpacity>
                {showRules && rulesCard}
              </>
            )}

            {/* Join requests (admin) */}
            {team?.isAdmin && (team.joinRequests || []).length > 0 && (
              <View style={styles.card}>
                <View style={styles.sectionHead}>
                  <Ionicons name="person-add-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.sectionTitle}>Join requests</Text>
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>{(team.joinRequests || []).length}</Text>
                  </View>
                </View>
                {(team.joinRequests || []).map((r) => (
                  <View key={r.id} style={styles.reqRow}>
                    <Avatar name={r.name} size={36} />
                    <Text style={styles.reqName} numberOfLines={1}>
                      {r.name}
                    </Text>
                    <TouchableOpacity
                      style={styles.approveBtn}
                      onPress={() => run(() => approveJoin(r.id), 'Approved')}
                    >
                      <Text style={styles.approveText}>Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.rejectBtn}
                      onPress={() => run(() => rejectJoin(r.id))}
                    >
                      <Text style={styles.rejectText}>Decline</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            {/* Your squads (active squad case) */}
            {team && (teams || []).length > 1 && squadsCard}
          </>
        )}

        {/* ================= MANAGE TAB ================= */}
        {tab === 'manage' && (
          <>
            {!team ? (
              <View style={styles.emptyCard}>
                <Ionicons name="people-outline" size={40} color={COLORS.muted} />
                <Text style={styles.emptyTitle}>No active squad</Text>
                <Text style={styles.hint}>
                  Create or join a squad from the Hub tab to manage members and rules.
                </Text>
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => setTab('hub')}>
                  <Text style={styles.secondaryText}>Go to Hub</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                {/* Members */}
                <View style={styles.card}>
                  <View style={styles.sectionHead}>
                    <Ionicons name="people" size={18} color={COLORS.primary} />
                    <Text style={styles.sectionTitle}>Members</Text>
                    <Text style={styles.sectionCount}>{memberCount}</Text>
                  </View>

                  {(team.members || []).map((m) => {
                    const isSelf = m.id === String(user?._id);
                    const isAdminMember = m.id === String(team.ownerId || '');
                    const canRemove =
                      !isSelf &&
                      (m.strikes || 0) >= 3 &&
                      (team.isAdmin || isAdminMember);
                    const canTransfer = team.isAdmin && !isSelf;

                    return (
                      <View key={m.id} style={styles.memberRow}>
                        <Avatar name={m.name} size={40} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.memberName} numberOfLines={1}>
                            {m.name}
                            {isSelf ? ' (you)' : ''}
                          </Text>
                          <Text style={styles.memberMeta}>
                            {isAdminMember ? 'Admin' : 'Member'}
                            {(m.strikes || 0) > 0 ? ` · ⚠ ${m.strikes} strikes` : ''}
                            {m.isActive ? ' · active today' : ''}
                          </Text>
                        </View>
                        <View style={styles.memberActions}>
                          {canTransfer && (
                            <TouchableOpacity
                              onPress={() =>
                                run(() => transferAdmin(m.id), 'Admin transferred')
                              }
                            >
                              <Text style={styles.actionLink}>Make admin</Text>
                            </TouchableOpacity>
                          )}
                          {canRemove && (
                            <TouchableOpacity
                              onPress={() =>
                                run(() => removeTeamMember(m.id), 'Removed')
                              }
                            >
                              <Text style={[styles.actionLink, { color: COLORS.danger }]}>
                                Remove
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>

                {/* Rules */}
                <View style={styles.card}>
                  <View style={styles.sectionHead}>
                    <Ionicons name="information-circle-outline" size={18} color={COLORS.primary} />
                    <Text style={styles.sectionTitle}>
                      {team.isAdmin ? 'Admin rules' : 'Squad rules'}
                    </Text>
                  </View>
                  <Text style={styles.ruleText}>
                    {team.isAdmin
                      ? '• Members need 3 strikes before you can remove them.\n• You cannot remove yourself — use Leave squad.\n• You can transfer admin anytime.'
                      : '• Admin can remove a member after 3 strikes.\n• You can remove the admin only after they have 3 strikes.\n• Admin cannot remove themselves — they must Leave.'}
                  </Text>
                </View>

                {/* Leave */}
                <TouchableOpacity
                  style={styles.dangerBtn}
                  onPress={() =>
                    Alert.alert(
                      'Leave squad?',
                      'You restart Blue Tick at zero. The squad keeps its progress.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Leave',
                          style: 'destructive',
                          onPress: () => run(() => leaveTeam(), 'Left squad. Solo from zero.'),
                        },
                      ]
                    )
                  }
                  activeOpacity={0.9}
                >
                  <Ionicons name="exit-outline" size={18} color={COLORS.danger} />
                  <Text style={styles.dangerText}>Leave active squad</Text>
                </TouchableOpacity>
              </>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: COLORS.text,
    fontWeight: '900',
    fontSize: 18,
  },

  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 4,
    backgroundColor: COLORS.cardStrong,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 11,
  },
  tabOn: {
    backgroundColor: COLORS.primary,
  },
  tabText: {
    color: COLORS.muted,
    fontWeight: '700',
    fontSize: 13,
  },
  tabTextOn: {
    color: COLORS.onPrimary,
  },

  heroCard: {
    ...GLASS,
    padding: 18,
    gap: 12,
    borderRadius: 20,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  heroBadgeText: {
    color: COLORS.onPrimary,
    fontWeight: '800',
    fontSize: 11,
    letterSpacing: 0.6,
  },
  adminPill: {
    backgroundColor: 'rgba(201,206,212,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  adminPillText: {
    color: COLORS.primary,
    fontWeight: '800',
    fontSize: 11,
  },
  heroName: {
    color: COLORS.text,
    fontWeight: '900',
    fontSize: 22,
    letterSpacing: -0.3,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.cardStrong,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  codeLabel: {
    color: COLORS.muted,
    fontWeight: '800',
    fontSize: 11,
    letterSpacing: 1,
  },
  codeValue: {
    color: COLORS.text,
    fontWeight: '900',
    fontSize: 20,
    letterSpacing: 3,
  },

  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardStrong,
    borderRadius: 14,
    paddingVertical: 12,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statNum: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 16,
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: COLORS.border,
  },

  memberPreview: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrap: {
    borderWidth: 2,
    borderColor: COLORS.card,
    borderRadius: 20,
  },
  moreMembers: {
    marginLeft: 8,
    color: COLORS.muted,
    fontWeight: '700',
    fontSize: 13,
  },

  card: {
    ...GLASS,
    padding: 16,
    gap: 12,
    borderRadius: 18,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 15,
    flex: 1,
  },
  sectionCount: {
    color: COLORS.muted,
    fontWeight: '700',
    fontSize: 13,
  },
  countPill: {
    backgroundColor: COLORS.primary,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  countPillText: {
    color: COLORS.onPrimary,
    fontWeight: '800',
    fontSize: 12,
  },

  hint: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
  },

  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 14,
  },
  primaryText: {
    color: COLORS.onPrimary,
    fontWeight: '800',
    fontSize: 15,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryText: {
    color: COLORS.primary,
    fontWeight: '800',
    fontSize: 15,
  },

  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.cardStrong,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 15,
  },
  joinBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  joinBtnDisabled: {
    opacity: 0.4,
  },

  reqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reqName: {
    flex: 1,
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 14,
  },
  approveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  approveText: {
    color: COLORS.onPrimary,
    fontWeight: '800',
    fontSize: 13,
  },
  rejectBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rejectText: {
    color: COLORS.muted,
    fontWeight: '700',
    fontSize: 13,
  },

  squadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  squadRowActive: {
    borderColor: COLORS.primary,
    backgroundColor: 'rgba(99, 140, 255, 0.08)',
  },
  squadBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  squadBadgeText: {
    color: COLORS.onPrimary,
    fontWeight: '900',
    fontSize: 16,
  },
  shareIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  nameInput: {
    flex: 1,
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  diceBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameHint: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: -4,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  squadName: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 14,
    flex: 1,
  },
  squadMeta: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 2,
  },
  activePill: {
    backgroundColor: 'rgba(80,200,120,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  activePillText: {
    color: '#50c878',
    fontWeight: '800',
    fontSize: 10,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 36,
  },
  smallBtnText: {
    color: COLORS.onPrimary,
    fontWeight: '800',
    fontSize: 12,
  },

  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  memberName: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 14,
  },
  memberMeta: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 2,
  },
  memberActions: {
    gap: 6,
    alignItems: 'flex-end',
  },
  actionLink: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 12,
  },

  langRow: { flexDirection: 'row', gap: 8 },
  langChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  langChipOn: { backgroundColor: COLORS.primary },
  langChipText: { color: COLORS.text, fontWeight: '700', fontSize: 12 },
  ruleText: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 20,
  },

  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(240,100,95,0.45)',
    borderRadius: 14,
    paddingVertical: 14,
    backgroundColor: 'rgba(240,100,95,0.08)',
  },
  dangerText: {
    color: COLORS.danger,
    fontWeight: '800',
    fontSize: 15,
  },

  emptyCard: {
    ...GLASS,
    padding: 28,
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
  },
  emptyTitle: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 17,
  },

  /* ===== Improved Create / Join empty state ===== */
  emptyHero: {
    alignItems: 'center',
    paddingVertical: 8,
    gap: 10,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(99, 140, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyHeroTitle: {
    color: COLORS.text,
    fontWeight: '900',
    fontSize: 22,
    letterSpacing: -0.3,
  },
  emptyHeroSub: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  actionCards: {
    gap: 14,
  },
  createCard: {
    ...GLASS,
    borderRadius: 20,
    padding: 20,
    gap: 12,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: 'rgba(99, 140, 255, 0.08)',
  },
  createIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createTitle: {
    color: COLORS.text,
    fontWeight: '900',
    fontSize: 18,
  },
  createSub: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  createCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 4,
  },
  createCtaText: {
    color: COLORS.onPrimary,
    fontWeight: '800',
    fontSize: 15,
  },
  joinCard: {
    ...GLASS,
    borderRadius: 20,
    padding: 18,
    gap: 14,
  },
  joinHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  joinIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(99, 140, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinTitle: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 16,
  },
  joinSub: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 2,
  },
  joinInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  joinInput: {
    flex: 1,
    backgroundColor: COLORS.cardStrong,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 16,
    letterSpacing: 2,
    textAlign: 'center',
  },
  joinCta: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  joinCtaDisabled: {
    opacity: 0.4,
  },
  joinCtaText: {
    color: COLORS.onPrimary,
    fontWeight: '800',
    fontSize: 15,
  },
  joinNote: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'center',
    opacity: 0.85,
  },
});
