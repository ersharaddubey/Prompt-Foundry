import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Share, Linking, TextInput, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, GLASS } from '../constants/config';
import { PENALTY, createTeam, joinTeam, leaveTeam, resetChallenge } from '../utils/doorProgress';
import { referralLink, PLAY_URL } from '../utils/referral';

function buildShareMessage({ done, name, streak, longest, opened, recoverable, code, team }) {
  const link = referralLink(code) || PLAY_URL;
  const teamLine = team?.name
    ? `\n👥 Team: ${team.name} (${(team.members || []).map((m) => m.name).join(', ')})`
    : '';

  if (done) {
    const streakLine = longest >= 7 ? `\n🔥 Best streak: ${longest} days` : '';
    return (
      `✅ ${name} earned the Prompt Foundry Blue Tick!${teamLine}\n` +
      `100-door challenge complete.${streakLine}\n` +
      `Join the challenge 👇\n${link}`
    );
  }

  if (recoverable > 0 && team) {
    return (
      `😅 Team streak at risk — ${team.name} needs every member to share!\n` +
      `${Math.min(opened, 100)}/100 doors · join us 👇\n${link}`
    );
  }

  if (recoverable > 0) {
    return (
      `😅 Almost lost my Blue Tick streak… recovering now!\n` +
      `${name} is on the 100-door challenge (${Math.min(opened, 100)}/100).\n` +
      `Join me 👇\n${link}`
    );
  }

  if (team?.code) {
    return (
      `👥 Join my Blue Tick team "${team.name}"!\n` +
      `Code: ${team.code}\n` +
      `${Math.min(opened, 100)}/100 doors — anyone plays, whole team advances.\n` +
      `${link}`
    );
  }

  if (streak >= 7) {
    return (
      `🔥 ${streak}-day streak on Prompt Foundry Blue Tick!\n` +
      `${name} · ${Math.min(opened, 100)}/100 doors open\n` +
      `Can you beat this? 👇\n${link}`
    );
  }

  if (opened >= 25) {
    return (
      `🚪 ${Math.min(opened, 100)}/100 doors done on the Blue Tick challenge!\n` +
      `${name} is grinding for the verified tick ✅\n` +
      `Join the 100-door challenge 👇\n${link}`
    );
  }

  return `Join me on Prompt Foundry — AI prompts & Blue Tick 100-door challenge 🔥\n${link}`;
}

export default function BlueTickCard({ progress, user, onRecovered, onProgress, sharing, setSharing }) {
  const done = progress?.completed;
  const streak = progress?.streak || 0;
  const longest = progress?.longestStreak || 0;
  const freeze = progress?.freezeTokens || 0;
  const recoverable = progress?.recoverableDays || 0;
  const platforms = progress?.sharePlatformsToday || [];
  const opened = progress?.opened || 0;
  const total = progress?.totalCompleted || 0;
  const name = user?.name || 'Creator';
  const code = user?.profileId || '';
  const team = progress?.team || null;
  const isTeam = progress?.mode === 'team' && team;
  const shareRecover = team?.shareRecover;

  const [joinCode, setJoinCode] = useState('');
  const [teamBusy, setTeamBusy] = useState(false);
  const [showTeamForm, setShowTeamForm] = useState(false);

  const shareMessage = buildShareMessage({
    done, name, streak, longest, opened, recoverable, code, team,
  });

  const doShare = async (platform) => {
    if (sharing) return;
    setSharing?.(true);
    try {
      if (platform === 'whatsapp') {
        const url = `whatsapp://send?text=${encodeURIComponent(shareMessage)}`;
        const can = await Linking.canOpenURL(url).catch(() => false);
        if (can) await Linking.openURL(url);
        else await Share.share({ message: shareMessage });
      } else {
        await Share.share({ message: shareMessage });
      }
      if (recoverable > 0 && onRecovered) await onRecovered(platform);
    } catch (_) {
    } finally {
      setSharing?.(false);
    }
  };

  const runTeam = async (fn) => {
    if (teamBusy) return;
    setTeamBusy(true);
    try {
      const next = await fn();
      onProgress?.(next);
    } catch (e) {
      Alert.alert('Team', e.response?.data?.message || e.message);
    } finally {
      setTeamBusy(false);
    }
  };

  const showStreakShare = !done && recoverable <= 0 && streak >= 7 && !isTeam;
  const showProgressShare = !done && recoverable <= 0 && opened >= 10 && !showStreakShare && !isTeam;

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.tickCircle}>
          <Ionicons
            name={done ? 'checkmark-circle' : isTeam ? 'people' : 'shield-outline'}
            size={28}
            color={done ? '#1D9BF0' : COLORS.primary}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {done ? 'Blue Tick Holder' : isTeam ? team.name : 'Blue Tick Challenge'}
          </Text>
          <Text style={styles.sub}>
            {done
              ? 'Verified · 100 doors complete'
              : isTeam
                ? `Team · ${Math.min(opened, 100)}/100 · code ${team.code}`
                : `${Math.min(opened, 100)}/100 doors · level ${progress?.level || 1}`}
          </Text>
        </View>
        {done && (
          <View style={styles.pill}>
            <Text style={styles.pillText}>VERIFIED</Text>
          </View>
        )}
        {isTeam && !done && (
          <View style={[styles.pill, { backgroundColor: 'rgba(99,102,241,0.25)' }]}>
            <Text style={[styles.pillText, { color: '#818CF8' }]}>TEAM</Text>
          </View>
        )}
      </View>

      {isTeam && (
        <View style={styles.teamBox}>
          <Text style={styles.teamLabel}>Team roster (shared progress)</Text>
          <Text style={styles.teamNames}>
            {(team.members || []).map((m) => m.name).join(' · ') || '—'}
          </Text>
          <Text style={styles.teamHint}>
            Koi bhi door khole / complete kare — poori team next stage pe jaati hai. Stick team card pe lagti hai.
          </Text>
          <View style={styles.teamActions}>
            <TouchableOpacity
              style={styles.teamBtn}
              disabled={teamBusy}
              onPress={() =>
                Share.share({
                  message: `Join my Blue Tick team "${team.name}"!\nCode: ${team.code}\n${referralLink(code) || PLAY_URL}`,
                }).catch(() => {})
              }
            >
              <Text style={styles.teamBtnText}>Invite code</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.teamBtn, styles.leaveBtn]}
              disabled={teamBusy}
              onPress={() =>
                Alert.alert('Leave team?', 'Progress stays with the team.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Leave', style: 'destructive', onPress: () => runTeam(() => leaveTeam()) },
                ])
              }
            >
              <Text style={[styles.teamBtnText, { color: '#F87171' }]}>Leave</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statVal}>🔥 {streak}</Text>
          <Text style={styles.statLabel}>Streak</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statVal}>🏆 {longest}</Text>
          <Text style={styles.statLabel}>Best</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statVal}>🛡️ {freeze}</Text>
          <Text style={styles.statLabel}>Freeze</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statVal}>{total}</Text>
          <Text style={styles.statLabel}>Total</Text>
        </View>
      </View>

      {freeze > 0 && (
        <Text style={styles.note}>
          🛡️ {freeze} freeze stick{freeze === 1 ? '' : 's'}
          {isTeam ? ' (team)' : ''} — each covers 1 missed hard day before doors close.
        </Text>
      )}

      {recoverable > 0 && (
        <View style={styles.recoverBox}>
          <Text style={styles.recoverTitle}>
            {isTeam ? 'Team stick' : 'Streak broke'} · {recoverable} day{recoverable === 1 ? '' : 's'} recoverable
          </Text>
          {isTeam && shareRecover ? (
            <Text style={styles.recoverBody}>
              Poori team ko share karna hoga. {shareRecover.have}/{shareRecover.need} members done.
              {shareRecover.waitingNames?.length
                ? ` Waiting: ${shareRecover.waitingNames.join(', ')}.`
                : ' All shared — recovering…'}
            </Text>
          ) : (
            <Text style={styles.recoverBody}>
              Share on 1 app → reopen {PENALTY} doors + fix 1 day. WhatsApp + Instagram = 2 days.
            </Text>
          )}
          <View style={styles.shareRow}>
            <TouchableOpacity
              style={[styles.shareBtn, (isTeam ? shareRecover?.iShared : platforms.includes('whatsapp')) && styles.shareDone]}
              disabled={!!sharing || (isTeam ? shareRecover?.iShared : platforms.includes('whatsapp'))}
              onPress={() => doShare('whatsapp')}
            >
              <Ionicons name="logo-whatsapp" size={18} color="#fff" />
              <Text style={styles.shareText}>
                {isTeam && shareRecover?.iShared ? 'You shared' : platforms.includes('whatsapp') ? 'Done' : 'WhatsApp'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.shareBtn, styles.igBtn, (isTeam ? shareRecover?.iShared : platforms.includes('instagram')) && styles.shareDone]}
              disabled={!!sharing || (isTeam ? shareRecover?.iShared : platforms.includes('instagram'))}
              onPress={() => doShare('instagram')}
            >
              <Ionicons name="logo-instagram" size={18} color="#fff" />
              <Text style={styles.shareText}>
                {isTeam && shareRecover?.iShared ? 'You shared' : platforms.includes('instagram') ? 'Done' : 'Instagram'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {done && recoverable <= 0 && (
        <TouchableOpacity style={styles.shareWide} onPress={() => doShare('other')} disabled={!!sharing}>
          <Ionicons name="share-outline" size={18} color="#fff" />
          <Text style={styles.shareText}>Share my Blue Tick ✅</Text>
        </TouchableOpacity>
      )}

      {showStreakShare && (
        <TouchableOpacity style={[styles.shareWide, styles.streakShare]} onPress={() => doShare('other')} disabled={!!sharing}>
          <Ionicons name="flame" size={18} color="#fff" />
          <Text style={styles.shareText}>Share {streak}-day streak 🔥</Text>
        </TouchableOpacity>
      )}

      {showProgressShare && (
        <TouchableOpacity style={[styles.shareWide, styles.progressShare]} onPress={() => doShare('other')} disabled={!!sharing}>
          <Ionicons name="share-outline" size={18} color="#fff" />
          <Text style={styles.shareText}>Share progress ({Math.min(opened, 100)}/100)</Text>
        </TouchableOpacity>
      )}

      {isTeam && recoverable <= 0 && !done && (
        <TouchableOpacity style={[styles.shareWide, styles.progressShare]} onPress={() => doShare('other')} disabled={!!sharing}>
          <Ionicons name="people" size={18} color="#fff" />
          <Text style={styles.shareText}>Share team invite</Text>
        </TouchableOpacity>
      )}

      {!isTeam && !done && (
        <View style={styles.teamForm}>
          <TouchableOpacity onPress={() => setShowTeamForm((v) => !v)}>
            <Text style={styles.teamFormToggle}>
              {showTeamForm ? 'Hide team options' : '👥 Play as a team'}
            </Text>
          </TouchableOpacity>
          {showTeamForm && (
            <>
              <TouchableOpacity
                style={styles.shareWide}
                disabled={teamBusy}
                onPress={() => runTeam(() => createTeam(`${name}'s squad`))}
              >
                <Text style={styles.shareText}>Create team</Text>
              </TouchableOpacity>
              <View style={styles.joinRow}>
                <TextInput
                  style={styles.joinInput}
                  placeholder="Team code"
                  placeholderTextColor={COLORS.muted}
                  autoCapitalize="characters"
                  value={joinCode}
                  onChangeText={setJoinCode}
                />
                <TouchableOpacity
                  style={styles.joinBtn}
                  disabled={teamBusy || joinCode.trim().length < 4}
                  onPress={() => runTeam(() => joinTeam(joinCode.trim()))}
                >
                  <Text style={styles.shareText}>Join</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      )}

      {!done && recoverable <= 0 && code && !isTeam ? (
        <Text style={styles.note}>Invite friends: if they install with your link, you get +7 freeze sticks.</Text>
      ) : null}

      <TouchableOpacity
        style={styles.resetBtn}
        disabled={teamBusy}
        onPress={() =>
          Alert.alert(
            'Fresh start?',
            'Saari door progress + team membership clear ho jayegi. Wapas 0 se start.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Reset',
                style: 'destructive',
                onPress: () =>
                  runTeam(async () => {
                    const next = await resetChallenge();
                    Alert.alert('Reset', 'Challenge cleared. Start from door 1.');
                    return next;
                  }),
              },
            ]
          )
        }
      >
        <Text style={styles.resetText}>Start over (clear data)</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...GLASS,
    marginHorizontal: 12,
    marginBottom: 10,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(29,155,240,0.35)',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tickCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(29,155,240,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  sub: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  pill: {
    backgroundColor: 'rgba(29,155,240,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pillText: { color: '#1D9BF0', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { alignItems: 'center', flex: 1 },
  statVal: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  statLabel: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  note: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
  recoverBox: {
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  recoverTitle: { color: '#F59E0B', fontWeight: '800', fontSize: 14 },
  recoverBody: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
  shareRow: { flexDirection: 'row', gap: 10 },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#25D366',
    borderRadius: 12,
    paddingVertical: 11,
  },
  igBtn: { backgroundColor: '#E1306C' },
  shareDone: { opacity: 0.45 },
  shareText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  shareWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1D9BF0',
    borderRadius: 12,
    paddingVertical: 12,
  },
  streakShare: { backgroundColor: '#F97316' },
  progressShare: { backgroundColor: '#6366F1' },
  teamBox: {
    backgroundColor: 'rgba(99,102,241,0.12)',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  teamLabel: { color: '#A5B4FC', fontWeight: '800', fontSize: 12 },
  teamNames: { color: COLORS.text, fontWeight: '700', fontSize: 14, lineHeight: 20 },
  teamHint: { color: COLORS.textSecondary, fontSize: 11, lineHeight: 16 },
  teamActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  teamBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  leaveBtn: { backgroundColor: 'rgba(248,113,113,0.12)' },
  teamBtnText: { color: COLORS.text, fontWeight: '700', fontSize: 12 },
  teamForm: { gap: 10 },
  teamFormToggle: { color: COLORS.primary, fontWeight: '800', fontSize: 14 },
  joinRow: { flexDirection: 'row', gap: 8 },
  joinInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.text,
    fontWeight: '700',
    letterSpacing: 1,
  },
  joinBtn: {
    backgroundColor: '#6366F1',
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  resetBtn: { alignItems: 'center', paddingVertical: 8 },
  resetText: { color: '#F87171', fontWeight: '700', fontSize: 12 },
});
