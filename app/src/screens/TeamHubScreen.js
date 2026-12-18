import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
  ScrollView,
  Share,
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

export default function TeamHubScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tab: tabParam } = useLocalSearchParams();
  const { user } = useAuth();
  const [tab, setTab] = useState(tabParam === 'manage' ? 'manage' : 'hub');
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

  const shareInvite = () => {
    if (!team) return;
    const link = referralLink(profileCode) || PLAY_URL;
    Share.share({
      message:
        `Join my Blue Tick squad "${team.name}"\n` +
        `Code: ${team.code}\n` +
        `${opened}/100 doors · shared progress\n` +
        `Request to join — admin approves.\n${link}`,
    }).catch(() => {});
  };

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

                <TouchableOpacity style={styles.primaryBtn} onPress={shareInvite} activeOpacity={0.9}>
                  <Ionicons name="share-social-outline" size={18} color={COLORS.onPrimary} />
                  <Text style={styles.primaryText}>Invite friends</Text>
                </TouchableOpacity>
              </View>
            ) : (
              /* Empty / Create + Join */
              <View style={styles.card}>
                <View style={styles.sectionHead}>
                  <Ionicons name="people-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.sectionTitle}>Create or join a squad</Text>
                </View>
                <Text style={styles.hint}>
                  Create a squad and share the code, or enter a code to request join. Admin approves every request.
                </Text>

                <TouchableOpacity
                  style={styles.primaryBtn}
                  disabled={busy}
                  onPress={() =>
                    run(() => createTeam(`${name}'s squad`), 'Squad created. Share the code!')
                  }
                  activeOpacity={0.9}
                >
                  <Ionicons name="add-circle-outline" size={18} color={COLORS.onPrimary} />
                  <Text style={styles.primaryText}>Create squad</Text>
                </TouchableOpacity>

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>or join with code</Text>
                  <View style={styles.dividerLine} />
                </View>

                <View style={styles.row}>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter squad code"
                    placeholderTextColor={COLORS.placeholder}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    value={code}
                    onChangeText={setCode}
                  />
                  <TouchableOpacity
                    style={[
                      styles.joinBtn,
                      (busy || code.trim().length < 4) && styles.joinBtnDisabled,
                    ]}
                    disabled={busy || code.trim().length < 4}
                    onPress={() =>
                      run(() => requestJoinTeam(code.trim()), 'Request sent. Wait for admin.')
                    }
                    activeOpacity={0.9}
                  >
                    <Text style={styles.primaryText}>Join</Text>
                  </TouchableOpacity>
                </View>
              </View>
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

            {/* Your other squads quick list */}
            {(teams || []).length > 0 && (
              <View style={styles.card}>
                <View style={styles.sectionHead}>
                  <Ionicons name="layers-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.sectionTitle}>Your squads</Text>
                </View>
                {teams.map((g) => (
                  <View key={g.id} style={styles.squadRow}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.squadName} numberOfLines={1}>
                          {g.name}
                        </Text>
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
                    {!g.isActive && (
                      <TouchableOpacity
                        style={styles.smallBtn}
                        onPress={() =>
                          run(() => setActiveTeam(g.id), 'This squad is now active.')
                        }
                      >
                        <Text style={styles.smallBtnText}>Set active</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </View>
            )}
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
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.2,
  },

  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    backgroundColor: COLORS.card,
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
    fontSize: 14,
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
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 15,
    backgroundColor: COLORS.cardStrong,
  },
  joinBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  joinBtnDisabled: {
    opacity: 0.4,
  },

  reqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  reqName: {
    flex: 1,
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 14,
  },
  approveBtn: {
    backgroundColor: 'rgba(76,195,138,0.18)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  approveText: {
    color: COLORS.success,
    fontWeight: '800',
    fontSize: 13,
  },
  rejectBtn: {
    backgroundColor: 'rgba(240,100,95,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  rejectText: {
    color: COLORS.danger,
    fontWeight: '800',
    fontSize: 13,
  },

  squadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  squadName: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 15,
    flex: 1,
  },
  squadMeta: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  activePill: {
    backgroundColor: 'rgba(201,206,212,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  activePillText: {
    color: COLORS.primary,
    fontWeight: '900',
    fontSize: 10,
    letterSpacing: 0.5,
  },
  smallBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  smallBtnText: {
    color: COLORS.primary,
    fontWeight: '800',
    fontSize: 12,
  },

  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  memberName: {
    color: COLORS.text,
    fontWeight: '800',
    fontSize: 15,
  },
  memberMeta: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  memberActions: {
    gap: 8,
    alignItems: 'flex-end',
  },
  actionLink: {
    color: COLORS.primary,
    fontWeight: '800',
    fontSize: 13,
  },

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
});
