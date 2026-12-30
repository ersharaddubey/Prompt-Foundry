import { themed } from '../utils/themed';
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
  requestJoinTeamById,
  discoverTeams,
  listMyTeams,
  setActiveTeam,
  leaveTeam,
  approveJoin,
  rejectJoin,
  removeTeamMember,
  transferAdmin,
  loadProgress,
  claimDailyBonus,
  shareRecover,
} from '../utils/doorProgress';
import { referralLink, PLAY_URL } from '../utils/referral';
import { shareText } from '../utils/share';
import { getTeamRules, getGroupCreateRules } from '../constants/teamRules';
import { CHALLENGE_LANGUAGES, useChallengeLang } from '../utils/challengeLang';
import { getCached, setCached, userKey } from '../utils/cache';
import { randomSquadName, cleanSquadName, DEFAULT_SQUAD_NAME, SQUAD_BRAND } from '../utils/teamNames';
import AdBanner from '../components/AdBanner';

export default function TeamHubScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tab: tabParam } = useLocalSearchParams();
  const { user } = useAuth();
  const [tab, setTab] = useState(tabParam === 'manage' ? 'manage' : 'hub');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [squadName, setSquadName] = useState(() => DEFAULT_SQUAD_NAME);
  const [teams, setTeams] = useState(() => getCached(userKey(user?._id, 'teams')) || []);
  const [openSquads, setOpenSquads] = useState([]);
  const [showNew, setShowNew] = useState(false);
  const [progress, setProgress] = useState(null);
  const [rulesRead, setRulesRead] = useState(() => !!getCached('teamRulesRead'));
  const [showRules, setShowRules] = useState(false);
  const [showStartAd, setShowStartAd] = useState(false);
  const [pendingPlay, setPendingPlay] = useState(null);
  const [startAdDone, setStartAdDone] = useState(false);
  const { lang, choose: chooseLang } = useChallengeLang();
  const rules = getTeamRules(lang);
  const acceptRules = () => { setCached('teamRulesRead', true); setRulesRead(true); setShowRules(false); };

  const reload = useCallback(async () => {
    if (!user?._id) return;
    try {
      const [list, prog] = await Promise.all([listMyTeams(), loadProgress()]);
      setTeams(list?.teams || []);
      setCached(userKey(user._id, 'teams'), list?.teams || []);
      setProgress(prog);
    } catch (_) {}
    // Separate request: a failure here must not block the user's own squads.
    try {
      setOpenSquads((await discoverTeams())?.teams || []);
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

  const team = (teams || []).find((t) => t.isActive) || null;
  const hasSquad = (teams || []).length > 0;
  const opened = progress?.totalCompleted ?? progress?.opened ?? progress?.openedCount ?? 0;
  const streak = progress?.streak ?? 0;
  const freezes = progress?.freezeTokens ?? progress?.freezes ?? 0;
  const softWarning = !!progress?.softWarning;
  const bonusAvailable = !!progress?.bonusAvailable;
  const canShareRecover = !!progress?.canShareRecover;
  const recoverableDays = progress?.recoverableDays ?? 0;
  const memberCount = (team?.members || []).length;
  const name = user?.name || 'Player';

  const goBusinessGame = (target) => {
    const code = String(target?.code || '').toUpperCase();
    const hexRoom = /^[A-F0-9]{6}$/.test(code) ? code : '';
    if (hexRoom) {
      router.push({ pathname: '/business-game', params: { room: hexRoom, squad: code, freezeAd: freezes > 0 || softWarning ? '1' : '0' } });
    } else {
      router.push({ pathname: '/business-game', params: { squad: code, freezeAd: freezes > 0 || softWarning ? '1' : '0' } });
    }
  };

  const playSquad = async (g) => {
    const target = g || team;
    if (target && !target.isActive) {
      await run(() => setActiveTeam(target.id));
    }
    // Freeze active / soft miss → group start pe pehle ad, phir game
    if ((freezes > 0 || softWarning) && !startAdDone) {
      setPendingPlay(target);
      setShowStartAd(true);
      return;
    }
    goBusinessGame(target);
  };

  const finishStartAd = () => {
    setShowStartAd(false);
    setStartAdDone(true);
    const target = pendingPlay || team;
    setPendingPlay(null);
    if (target) goBusinessGame(target);
  };


  const joinFromList = (g) => {
    if (!rulesRead) {
      setShowNew(true);
      Alert.alert('Squad rules', 'Read the rules first, then tap Join.');
      return;
    }
    run(() => requestJoinTeamById(g.id), 'Join request sent');
  };

  const shareInvite = async () => {
    const profileCode = team?.code;
    const link = referralLink(profileCode) || PLAY_URL;
    await shareText(`Join my Business Game squad on Prompt Foundry! Code: ${profileCode || ''}\n${link}`);
  };

  const rulesCard = (
    <View style={styles.card}>
      <View style={styles.sectionHead}>
        <Ionicons name="book-outline" size={18} color={COLORS.primary} />
        <Text style={styles.sectionTitle}>Team + Business Game rules</Text>
      </View>
      <View style={styles.langRow}>
        {CHALLENGE_LANGUAGES.map((l) => (
          <TouchableOpacity key={l.code} style={[styles.langChip, lang === l.code && styles.langChipOn]} onPress={() => chooseLang(l.code)}>
            <Text style={[styles.langChipText, lang === l.code && { color: COLORS.onPrimary }]}>{l.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {(rules || []).map((r, i) => (
        <Text key={i} style={styles.ruleText}>{`${i + 1}. ${r}`}</Text>
      ))}
    </View>
  );

  const squadsCard = (teams || []).length > 0 && (
    <View style={styles.card}>
      <View style={styles.sectionHead}>
        <Ionicons name="people" size={18} color={COLORS.primary} />
        <Text style={styles.sectionTitle}>Your squads</Text>
        <Text style={styles.sectionCount}>{teams.length}</Text>
      </View>
      {(teams || []).map((g) => (
        <View key={g.id} style={[styles.squadRow, g.isActive && styles.squadRowActive]}>
          <View style={styles.squadBadge}>
            <Text style={styles.squadBadgeText}>{(g.name || '?').trim().charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.squadName} numberOfLines={1}>{g.name}</Text>
              {g.isActive && (
                <View style={styles.activePill}><Text style={styles.activePillText}>ACTIVE</Text></View>
              )}
            </View>
            <Text style={styles.squadMeta}>{g.code} · {(g.members || []).length} members</Text>
          </View>
          <TouchableOpacity style={styles.shareIconBtn} onPress={() => shareText(`Squad code: ${g.code}`)}>
            <Ionicons name="share-outline" size={16} color={COLORS.primary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.smallBtn} onPress={() => playSquad(g)} disabled={busy}>
            <Ionicons name="play" size={12} color={COLORS.onPrimary} />
            <Text style={styles.smallBtnText}>Play</Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );

  const openSquadsCard = (
    <View style={styles.card}>
      <View style={styles.sectionHead}>
        <Ionicons name="search" size={18} color={COLORS.primary} />
        <Text style={styles.sectionTitle}>Squads you can join</Text>
        <Text style={styles.sectionCount}>{openSquads.length}</Text>
      </View>
      {openSquads.length === 0 && <Text style={styles.hint}>There are no squads to join right now.</Text>}
      {openSquads.map((g) => (
        <View key={g.id} style={styles.squadRow}>
          <View style={styles.squadBadge}>
            <Text style={styles.squadBadgeText}>{(g.name || '?').trim().charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.squadName} numberOfLines={1}>{g.name}</Text>
            <Text style={styles.squadMeta}>{g.memberCount}/4 members</Text>
          </View>
          <TouchableOpacity style={[styles.smallBtn, g.requested && { opacity: 0.5 }]} onPress={() => joinFromList(g)} disabled={busy || g.requested}>
            <Text style={styles.smallBtnText}>{g.requested ? 'Requested' : 'Join'}</Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={22} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Squad</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.tabs}>
        <TouchableOpacity style={[styles.tab, tab === 'hub' && styles.tabOn]} onPress={() => setTab('hub')}>
          <Ionicons name="home" size={16} color={tab === 'hub' ? COLORS.onPrimary : COLORS.muted} />
          <Text style={[styles.tabText, tab === 'hub' && styles.tabTextOn]}>Hub</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'manage' && styles.tabOn]} onPress={() => setTab('manage')}>
          <Ionicons name="settings-outline" size={16} color={tab === 'manage' ? COLORS.onPrimary : COLORS.muted} />
          <Text style={[styles.tabText, tab === 'manage' && styles.tabTextOn]}>Manage</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 14 }} showsVerticalScrollIndicator={false}>
        {tab === 'hub' && (
          <>
            <TouchableOpacity style={styles.businessCard} onPress={() => router.push('/business-game')} activeOpacity={0.9}>
              <View style={styles.businessIconCircle}>
                <Ionicons name="business" size={22} color={COLORS.onPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.businessTitle}>Business Game</Text>
                <Text style={styles.businessSub}>Prompt Foundry · property trading, upgrades, auctions & multiplayer</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
            </TouchableOpacity>

            {team ? (
              <View style={styles.heroCard}>
                <Text style={styles.brandAbove}>{SQUAD_BRAND}</Text>
                <Text style={styles.brandSub}>League table · max 4 members</Text>
                <View style={styles.tableAd}>
                  <AdBanner placement="team" appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" closeable={false} visible refreshSeconds={45} />
                </View>
                <View style={styles.heroTop}>
                  <View style={styles.heroBadge}>
                    <Ionicons name="shield-checkmark" size={14} color={COLORS.onPrimary} />
                    <Text style={styles.heroBadgeText}>ACTIVE SQUAD</Text>
                  </View>
                  {team.isAdmin && (
                    <View style={styles.adminPill}><Text style={styles.adminPillText}>Admin</Text></View>
                  )}
                </View>
                <Text style={styles.heroName}>{team.name}</Text>
                <TouchableOpacity style={[styles.smallBtn, { alignSelf: 'flex-start' }]} onPress={() => router.push({ pathname: '/squad-call', params: { teamId: team.id } })}>
                  <Ionicons name="call" size={12} color={COLORS.onPrimary} />
                  <Text style={styles.smallBtnText}>Audio call</Text>
                </TouchableOpacity>
                <View style={styles.codeRow}>
                  <Text style={styles.codeLabel}>CODE</Text>
                  <Text style={styles.codeValue}>{team.code}</Text>
                </View>
                <View style={styles.statsRow}>
                  <View style={styles.stat}><Text style={styles.statNum}>{opened}</Text><Text style={styles.statLabel}>Matches</Text></View>
                  <View style={styles.statDivider} />
                  <View style={styles.stat}><Text style={styles.statNum}>🔥 {streak}</Text><Text style={styles.statLabel}>Streak</Text></View>
                  <View style={styles.statDivider} />
                  <View style={styles.stat}><Text style={styles.statNum}>🛡️ {freezes}</Text><Text style={styles.statLabel}>Freeze</Text></View>
                  <View style={styles.statDivider} />
                  <View style={styles.stat}><Text style={styles.statNum}>{memberCount}/4</Text><Text style={styles.statLabel}>Members</Text></View>
                </View>
                {(team.members || []).length > 0 && (
                  <View style={styles.memberPreview}>
                    {(team.members || []).slice(0, 6).map((m, i) => (
                      <View key={m.id || i} style={[styles.avatarWrap, { marginLeft: i === 0 ? 0 : -8 }]}>
                        <Avatar name={m.name} size={32} />
                      </View>
                    ))}
                    {memberCount > 6 && <Text style={styles.moreMembers}>+{memberCount - 6}</Text>}
                  </View>
                )}
                {softWarning ? (
                  <Text style={styles.warnHint}>⚠️ Soft miss warning — the next hard miss means a freeze or penalty. You’ll need to watch an ad when starting from the group.</Text>
                ) : null}
                {freezes > 0 ? (
                  <Text style={styles.hint}>🛡️ {freezes} freeze ready — tap Play to watch an ad, then Business Game.</Text>
                ) : (
                  <Text style={styles.hint}>Shared progress · rewards go to everyone · leave = you restart at 0</Text>
                )}
                <TouchableOpacity style={styles.primaryBtn} onPress={() => playSquad(team)} activeOpacity={0.9} disabled={busy}>
                  <Ionicons name="play" size={18} color={COLORS.onPrimary} />
                  <Text style={styles.primaryText}>Play · Business Game</Text>
                </TouchableOpacity>
                {bonusAvailable && (
                  <TouchableOpacity style={styles.secondaryBtn} disabled={busy} onPress={() => run(() => claimDailyBonus(), 'Daily bonus claimed · +1 freeze + 1h ad-free')} activeOpacity={0.9}>
                    <Text style={styles.secondaryText}>Claim daily bonus (+1 freeze · 1h ad-free)</Text>
                  </TouchableOpacity>
                )}
                {canShareRecover && (
                  <TouchableOpacity style={styles.secondaryBtn} disabled={busy} onPress={() => run(() => shareRecover('whatsapp'), `Share recover · ${recoverableDays} day(s) pending`)} activeOpacity={0.9}>
                    <Text style={styles.secondaryText}>Share to recover ({recoverableDays} day pending)</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={[styles.secondaryBtn, { flexDirection: 'row', justifyContent: 'center', gap: 8 }]} onPress={shareInvite} activeOpacity={0.9}>
                  <Ionicons name="share-social-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.secondaryText}>Invite friends</Text>
                </TouchableOpacity>
              </View>
            ) : hasSquad ? (
              <>{squadsCard}</>
            ) : (
                <View style={styles.emptyHero}>
                  <View style={styles.emptyIconWrap}>
                    <Ionicons name="people" size={36} color={COLORS.primary} />
                  </View>
                  <Text style={styles.emptyHeroTitle}>Play as a Squad</Text>
                  <Text style={styles.emptyHeroSub}>Create your own squad or join a friend&apos;s. Shared Business Game matches, streak & progress.</Text>
                </View>
            )}
            {team && (teams || []).length > 1 && squadsCard}
            {hasSquad && (
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowNew((v) => !v)}>
                <Text style={styles.secondaryText}>{showNew ? 'Close' : '+ Create new squad / Join with code'}</Text>
              </TouchableOpacity>
            )}
            {(!hasSquad || showNew) && (
              <>
                {!rulesRead ? (
                  <>
                    {rulesCard}
                    <TouchableOpacity style={styles.primaryBtn} onPress={acceptRules} activeOpacity={0.9}>
                      <Ionicons name="checkmark-circle-outline" size={18} color={COLORS.onPrimary} />
                      <Text style={styles.primaryText}>I&apos;ve read the rules</Text>
                    </TouchableOpacity>
                    <Text style={styles.hint}>Create Squad and Join Squad unlock after you read the rules.</Text>
                  </>
                ) : (
                  <>
                    <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowRules((v) => !v)}>
                      <Text style={styles.secondaryText}>{showRules ? 'Hide rules' : '📖 Team + Business Game rules'}</Text>
                    </TouchableOpacity>
                    {/* Group banate waqt Blue Tick ke saare rules hamesha dikhao */}
                    {rulesCard}
                    <View style={styles.actionCards}>
                      <View style={styles.createCard}>
                        <View style={styles.createIconCircle}>
                          <Ionicons name="add" size={28} color={COLORS.onPrimary} />
                        </View>
                        <Text style={styles.createTitle}>Create Squad</Text>
                        <Text style={styles.createSub}>Group create = Business Game team rules apply. Choose your own name or take a random Gen-Z one.</Text>
                        <TextInput style={styles.input} value={squadName} onChangeText={setSquadName} placeholder="Squad name" placeholderTextColor={COLORS.muted} />
                        <TouchableOpacity style={styles.refreshNameBtn} onPress={() => setSquadName(randomSquadName())}>
                          <Ionicons name="shuffle" size={16} color={COLORS.primary} />
                          <Text style={styles.refreshNameText}>Random name</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.primaryBtn} disabled={busy} onPress={() => run(() => createTeam(cleanSquadName(squadName) || randomSquadName()), 'Squad created · team rules active')}>
                          <Text style={styles.primaryText}>Create (rules apply)</Text>
                        </TouchableOpacity>
                      </View>
                      <View style={styles.joinCard}>
                        <View style={styles.joinIconCircle}>
                          <Ionicons name="enter-outline" size={26} color={COLORS.primary} />
                        </View>
                        <Text style={styles.createTitle}>Join Squad</Text>
                        <Text style={styles.createSub}>Enter your friend’s code.</Text>
                        <TextInput style={styles.input} value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="CODE" placeholderTextColor={COLORS.muted} />
                        <TouchableOpacity style={styles.primaryBtn} disabled={busy || !code.trim()} onPress={() => run(() => requestJoinTeam(code.trim()), 'Join request sent')}>
                          <Text style={styles.primaryText}>Request join</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </>
                )}
              </>
            )}
            {openSquadsCard}
          </>
        )}

        {tab === 'manage' && (
          <>
            {!team ? (
              <View style={styles.emptyCard}>
                <Ionicons name="people-outline" size={40} color={COLORS.muted} />
                <Text style={styles.emptyTitle}>No active squad</Text>
                <Text style={styles.hint}>Create or join a squad from the Hub tab to manage members.</Text>
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => setTab('hub')}>
                  <Text style={styles.secondaryText}>Go to Hub</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                {team.isAdmin && (team.joinRequests || []).length > 0 && (
                  <View style={styles.card}>
                    <View style={styles.sectionHead}>
                      <Ionicons name="person-add" size={18} color={COLORS.primary} />
                      <Text style={styles.sectionTitle}>Join requests</Text>
                      <Text style={styles.sectionCount}>{team.joinRequests.length}</Text>
                    </View>
                    {team.joinRequests.map((r) => (
                      <View key={r.id} style={styles.memberRow}>
                        <Avatar name={r.name} size={40} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.memberName} numberOfLines={1}>{r.name}</Text>
                        </View>
                        <View style={styles.memberActions}>
                          <TouchableOpacity hitSlop={12} accessibilityLabel="Approve" onPress={() => run(() => approveJoin(r.id), 'Approved')}>
                            <Ionicons name="checkmark-circle" size={28} color={COLORS.success} />
                          </TouchableOpacity>
                          <TouchableOpacity hitSlop={12} accessibilityLabel="Reject" onPress={() => run(() => rejectJoin(r.id), 'Rejected')}>
                            <Ionicons name="close-circle" size={28} color={COLORS.danger} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
                <View style={styles.card}>
                  <View style={styles.sectionHead}>
                    <Ionicons name="people" size={18} color={COLORS.primary} />
                    <Text style={styles.sectionTitle}>Members</Text>
                    <Text style={styles.sectionCount}>{memberCount}</Text>
                  </View>
                  {(team.members || []).map((m) => {
                    const isSelf = m.id === String(user?._id);
                    const isAdminMember = m.id === String(team.ownerId || '');
                    const canRemove = !isSelf && (m.strikes || 0) >= 3 && (team.isAdmin || isAdminMember);
                    const canTransfer = team.isAdmin && !isSelf;
                    return (
                      <View key={m.id} style={styles.memberRow}>
                        <Avatar name={m.name} size={40} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.memberName} numberOfLines={1}>{m.name}{isSelf ? ' (you)' : ''}</Text>
                          <Text style={styles.memberMeta}>
                            {isAdminMember ? 'Admin' : 'Member'}
                            {(m.strikes || 0) > 0 ? ` · ⚠ ${m.strikes} strikes` : ''}
                            {m.isActive ? ' · active today' : ''}
                          </Text>
                        </View>
                        <View style={styles.memberActions}>
                          {canTransfer && (
                            <TouchableOpacity onPress={() => Alert.alert('Transfer admin?', m.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Transfer', onPress: () => run(() => transferAdmin(m.id), 'Admin transferred') }])}>
                              <Ionicons name="swap-horizontal" size={18} color={COLORS.primary} />
                            </TouchableOpacity>
                          )}
                          {canRemove && (
                            <TouchableOpacity onPress={() => Alert.alert('Remove member?', m.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => run(() => removeTeamMember(m.id), 'Removed') }])}>
                              <Ionicons name="person-remove-outline" size={18} color={COLORS.danger} />
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
                <TouchableOpacity style={styles.dangerBtn} onPress={() => Alert.alert('Leave squad?', 'You restart at zero for this squad. The squad keeps its Business Game progress.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => run(() => leaveTeam(), 'Left squad. Solo from zero.') }])} activeOpacity={0.9}>
                  <Ionicons name="exit-outline" size={18} color={COLORS.danger} />
                  <Text style={styles.dangerText}>Leave active squad</Text>
                </TouchableOpacity>
              </>
            )}
          </>
        )}
      </ScrollView>
      {busy && (
        <View style={styles.busyOverlay}><ActivityIndicator size="large" color={COLORS.primary} /></View>
      )}
      {showStartAd && (
        <View style={styles.adGate}>
          <Text style={styles.adGateTitle}>Group start · Ad required</Text>
          <Text style={styles.adGateSub}>
            {freezes > 0 || softWarning
              ? 'Freeze / miss rule active. Business Game will start after you watch an ad.'
              : 'One ad before starting from the group.'}
          </Text>
          <View style={styles.adGateBanner}>
            <AdBanner placement="team" appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" closeable={false} visible />
          </View>
          <TouchableOpacity style={styles.primaryBtn} onPress={finishStartAd} activeOpacity={0.9}>
            <Text style={styles.primaryText}>Ad dekha · Start Business Game</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => { setShowStartAd(false); setPendingPlay(null); }} activeOpacity={0.9}>
            <Text style={styles.secondaryText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create(themed({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 12 },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { color: COLORS.text, fontWeight: '900', fontSize: 18 },
  tabs: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 4, backgroundColor: COLORS.cardStrong, borderRadius: 14, padding: 4, borderWidth: 1, borderColor: COLORS.border },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 11 },
  tabOn: { backgroundColor: COLORS.primary },
  tabText: { color: COLORS.muted, fontWeight: '700', fontSize: 13 },
  tabTextOn: { color: COLORS.onPrimary },
  heroCard: { ...GLASS, padding: 18, gap: 12, borderRadius: 20 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.primary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  heroBadgeText: { color: COLORS.onPrimary, fontWeight: '800', fontSize: 11, letterSpacing: 0.6 },
  adminPill: { backgroundColor: COLORS.cardStrong, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  adminPillText: { color: COLORS.primary, fontWeight: '700', fontSize: 11 },
  heroName: { color: COLORS.text, fontSize: 22, fontWeight: '900' },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  codeLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  codeValue: { color: COLORS.text, fontSize: 18, fontWeight: '800', letterSpacing: 2 },
  statsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  stat: { flex: 1, alignItems: 'center' },
  statNum: { color: COLORS.text, fontWeight: '800', fontSize: 16 },
  statLabel: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: 28, backgroundColor: COLORS.border },
  memberPreview: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  avatarWrap: { borderWidth: 2, borderColor: COLORS.bg, borderRadius: 20 },
  moreMembers: { color: COLORS.muted, marginLeft: 8, fontWeight: '700' },
  primaryBtn: { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { color: COLORS.onPrimary, fontWeight: '800', fontSize: 15 },
  secondaryBtn: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  secondaryText: { color: COLORS.primary, fontWeight: '700' },
  hint: { color: COLORS.muted, fontSize: 12, lineHeight: 17 },
  card: { ...GLASS, padding: 16, borderRadius: 16, gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  sectionTitle: { color: COLORS.text, fontWeight: '800', fontSize: 15, flex: 1 },
  sectionCount: { color: COLORS.muted, fontWeight: '700' },
  langRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  langChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: COLORS.cardStrong, borderWidth: 1, borderColor: COLORS.border },
  langChipOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  langChipText: { color: COLORS.muted, fontWeight: '700', fontSize: 12 },
  ruleText: { color: COLORS.muted, fontSize: 13, lineHeight: 18 },
  squadRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  squadRowActive: { backgroundColor: COLORS.cardStrong, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 12 },
  squadBadge: { width: 36, height: 36, borderRadius: 12, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  squadBadgeText: { color: COLORS.onPrimary, fontWeight: '900' },
  squadName: { color: COLORS.text, fontWeight: '800', flex: 1 },
  squadMeta: { color: COLORS.muted, fontSize: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  activePill: { backgroundColor: COLORS.primary, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  activePillText: { color: COLORS.onPrimary, fontSize: 10, fontWeight: '800' },
  shareIconBtn: { padding: 8 },
  smallBtn: { backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 4 },
  smallBtnText: { color: COLORS.onPrimary, fontWeight: '800', fontSize: 12 },
  emptyHero: { alignItems: 'center', paddingVertical: 12, gap: 8 },
  emptyIconWrap: { width: 72, height: 72, borderRadius: 24, backgroundColor: COLORS.cardStrong, alignItems: 'center', justifyContent: 'center' },
  emptyHeroTitle: { color: COLORS.text, fontSize: 22, fontWeight: '900' },
  emptyHeroSub: { color: COLORS.muted, textAlign: 'center', lineHeight: 20, paddingHorizontal: 12 },
  actionCards: { gap: 12 },
  createCard: { ...GLASS, padding: 16, borderRadius: 18, gap: 10 },
  joinCard: { ...GLASS, padding: 16, borderRadius: 18, gap: 10 },
  createIconCircle: { width: 48, height: 48, borderRadius: 16, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  joinIconCircle: { width: 48, height: 48, borderRadius: 16, backgroundColor: COLORS.cardStrong, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border },
  createTitle: { color: COLORS.text, fontWeight: '900', fontSize: 17 },
  createSub: { color: COLORS.muted, fontSize: 13 },
  input: { backgroundColor: COLORS.cardStrong, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 14, paddingVertical: 12, color: COLORS.text, fontWeight: '600' },
  refreshNameBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  refreshNameText: { color: COLORS.primary, fontWeight: '700', fontSize: 13 },
  emptyCard: { ...GLASS, padding: 24, borderRadius: 18, alignItems: 'center', gap: 10 },
  emptyTitle: { color: COLORS.text, fontWeight: '800', fontSize: 16 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  memberName: { color: COLORS.text, fontWeight: '700' },
  memberMeta: { color: COLORS.muted, fontSize: 12 },
  memberActions: { flexDirection: 'row', gap: 12 },
  dangerBtn: { borderWidth: 1, borderColor: COLORS.danger, borderRadius: 14, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  dangerText: { color: COLORS.danger, fontWeight: '800' },
  busyOverlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  brandAbove: {
    color: COLORS.primary,
    fontWeight: '900',
    fontSize: 20,
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  brandSub: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 8,
  },
  tableAd: {
    alignItems: 'center',
    marginBottom: 10,
    minHeight: 80,
  },
  warnHint: {
    color: '#F59E0B',
    fontSize: 12,
    lineHeight: 18,
  },
  adGate: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.92)',
    zIndex: 20,
    justifyContent: 'center',
    padding: 20,
    gap: 12,
  },
  adGateTitle: {
    color: COLORS.text,
    fontWeight: '900',
    fontSize: 18,
    textAlign: 'center',
  },
  adGateSub: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  adGateBanner: {
    alignItems: 'center',
    minHeight: 100,
    marginVertical: 8,
  },

  businessCard: { ...GLASS, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border },
  businessIconCircle: { width: 44, height: 44, borderRadius: 14, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  businessTitle: { color: COLORS.text, fontWeight: '800', fontSize: 16 },
  businessSub: { color: COLORS.muted, fontSize: 12, marginTop: 2, lineHeight: 16 },
}));
