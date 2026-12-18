import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, GLASS } from '../constants/config';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import { useChallengeLang } from '../utils/challengeLang';
import { loadLeaderboard, loadToday, submitAnswers } from '../utils/dailyGame';
import { referralLink } from '../utils/referral';
import { shareText } from '../utils/share';

const SECONDS_PER_QUESTION = 15;

// Chrome stays English like the rest of the app; the question text follows the Blue Tick Challenge language.
const COPY = {
  en: { start: 'Start today\'s challenge', intro: '5 quick questions. 15 seconds each. One try per day.', done: 'You played today. Next challenge in', timeUp: 'Time up', tap: 'Tap your answer' },
  hg: { start: 'Aaj ka challenge shuru karo', intro: '5 chhote sawaal. Har ek ke 15 second. Din me sirf ek baar.', done: 'Aaj aap khel chuke hain. Agla challenge', timeUp: 'Time khatam', tap: 'Apna jawab chuno' },
};

const pad = (n) => String(n).padStart(2, '0');
// Time left until the next IST midnight, when a new challenge is released.
const untilMidnightIST = () => {
  const IST = 5.5 * 3600000;
  const left = 86400000 - ((Date.now() + IST) % 86400000);
  const s = Math.floor(left / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
};

export default function DailyGameScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { lang, reload } = useChallengeLang();
  const t = COPY[lang];

  const [state, setState] = useState(null); // server stats + questions
  const [phase, setPhase] = useState('loading'); // loading | intro | playing | submitting | result
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(SECONDS_PER_QUESTION);
  const [result, setResult] = useState(null); // breakdown + review after submit
  const [tab, setTab] = useState('today');
  const [board, setBoard] = useState(null);
  const [clock, setClock] = useState(untilMidnightIST());
  const answers = useRef([]);

  const refresh = useCallback(async () => {
    try {
      const data = await loadToday();
      setState(data);
      setPhase(data.playedToday ? 'result' : 'intro');
    } catch (e) {
      Alert.alert('Could not load', e?.response?.data?.message || e.message);
      setPhase('intro');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    reload();
    if (!user) { router.replace('/login'); return; }
    if (phase === 'loading' || phase === 'result') refresh();
  }, [user?._id]));

  useEffect(() => {
    if (phase === 'loading' || phase === 'playing') return undefined;
    loadLeaderboard(tab).then(setBoard).catch(() => setBoard(null));
    return undefined;
  }, [tab, phase]);

  useEffect(() => {
    if (phase !== 'result') return undefined;
    const id = setInterval(() => setClock(untilMidnightIST()), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const finish = useCallback(async () => {
    setPhase('submitting');
    try {
      const data = await submitAnswers(answers.current);
      setResult(data);
      setState((s) => ({ ...s, ...data, questions: [] }));
      setPhase('result');
    } catch (e) {
      Alert.alert('Could not save', e?.response?.data?.message || e.message);
      refresh();
    }
  }, [refresh]);

  const pick = useCallback((choice) => {
    answers.current[index] = choice;
    if (index + 1 >= (state?.questions?.length || 5)) finish();
    else { setIndex((i) => i + 1); setLeft(SECONDS_PER_QUESTION); }
  }, [index, state, finish]);

  // Per-question countdown; running out counts as a skipped (wrong) answer.
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    if (left <= 0) { pick(null); return undefined; }
    const id = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, left, pick]);

  const start = () => {
    answers.current = [];
    setIndex(0);
    setLeft(SECONDS_PER_QUESTION);
    setResult(null);
    setPhase('playing');
  };

  const share = () => {
    const r = state?.result;
    if (!r) return;
    shareText(
      `Daily Game Challenge 🎯 I scored ${r.score} pts (${r.correct}/${r.total})${state.streak > 1 ? ` with a ${state.streak}-day streak 🔥` : ''}. Can you beat me? ${referralLink(user?.profileId)}`
    ).catch(() => {});
  };

  const q = state?.questions?.[index];

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Daily Game Challenge</Text>
        {state && <Text style={styles.fire}>{`🔥 ${state.streak || 0}`}</Text>}
      </View>

      {(phase === 'loading' || phase === 'submitting') && (
        <View style={styles.center}><ActivityIndicator color={COLORS.primary} size="large" /></View>
      )}

      {phase === 'playing' && q && (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 24 }}>
          <View style={styles.dots}>
            {state.questions.map((_, i) => <View key={i} style={[styles.dot, i <= index && styles.dotOn]} />)}
          </View>
          <View style={styles.track}><View style={[styles.fill, { width: `${(left / SECONDS_PER_QUESTION) * 100}%`, backgroundColor: left <= 5 ? COLORS.danger : COLORS.primary }]} /></View>
          <Text style={styles.help}>{`${q.type} · ${index + 1}/${state.questions.length} · ${left}s`}</Text>
          <Text style={styles.question}>{lang === 'hg' ? q.hg : q.en}</Text>
          <Text style={styles.help}>{t.tap}</Text>
          {q.choices.map((c) => (
            <TouchableOpacity key={c} style={styles.choice} onPress={() => pick(c)} accessibilityRole="button">
              <Text style={styles.choiceText}>{c}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {(phase === 'intro' || phase === 'result') && state && (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 24 }}>
          <View style={styles.statsRow}>
            <View style={styles.stat}><Text style={styles.statNum}>{state.streak}</Text><Text style={styles.statLabel}>Streak</Text></View>
            <View style={styles.stat}><Text style={styles.statNum}>{`❄️${state.freezes || 0}`}</Text><Text style={styles.statLabel}>Freeze</Text></View>
            <View style={styles.stat}><Text style={styles.statNum}>{state.totalPoints}</Text><Text style={styles.statLabel}>Points</Text></View>
            <View style={styles.stat}><Text style={styles.statNum}>{state.perfectDays}</Text><Text style={styles.statLabel}>Perfect</Text></View>
          </View>

          {phase === 'intro' && (
            <View style={styles.card}>
              <Text style={styles.question}>{state.streakAtRisk ? 'Keep your streak alive 🔥' : 'Ready?'}</Text>
              <Text style={styles.help}>{t.intro}</Text>
              {state.freezesNeeded > 0 && (
                <Text style={styles.notice}>{`❄️ You missed ${state.freezesNeeded === 1 ? 'a day' : `${state.freezesNeeded} days`}. Play today and ${state.freezesNeeded === 1 ? 'a freeze' : `${state.freezesNeeded} freezes`} will save your ${state.streak}-day streak.`}</Text>
              )}
              <Text style={styles.help}>{`Best streak: ${state.bestStreak}`}</Text>
              <Text style={styles.help}>❄️ Streak Freeze: earn one every 7 streak days (max 2). It saves your streak if you miss a day, automatically.</Text>
              <Text style={styles.help}>Points: 10 per correct answer, speed bonus up to 20, streak bonus up to 14, and 10 for a perfect score.</Text>
              <TouchableOpacity style={styles.button} onPress={start}>
                <Text style={styles.buttonText}>{t.start}</Text>
              </TouchableOpacity>
            </View>
          )}

          {phase === 'result' && state.result && (
            <View style={styles.card}>
              <Text style={styles.big}>{state.result.score} pts</Text>
              <Text style={styles.question}>{`${state.result.correct}/${state.result.total} correct · ${state.result.seconds}s`}</Text>
              {result?.breakdown && (
                <Text style={styles.help}>
                  {`Answers ${result.breakdown.base} + Speed ${result.breakdown.speed} + Streak ${result.breakdown.streak}${result.breakdown.perfect ? ` + Perfect ${result.breakdown.perfect}` : ''}`}
                </Text>
              )}
              {result?.freezeSpent > 0 && <Text style={styles.notice}>{`❄️ ${result.freezeSpent} freeze${result.freezeSpent > 1 ? 's' : ''} used. Your streak is saved!`}</Text>}
              {result?.freezeEarned > 0 && <Text style={styles.notice}>🎁 You earned a Streak Freeze for reaching a 7-day streak.</Text>}
              {result?.streakLost > 0 && <Text style={[styles.notice, { color: COLORS.danger }]}>{`Your ${result.streakLost}-day streak ended. A new one starts today.`}</Text>}
              {result?.review?.map((r, i) => (
                <Text key={r.id} style={[styles.help, { color: r.yours === r.right ? COLORS.success : COLORS.danger }]}>
                  {`${i + 1}. ${r.yours === r.right ? '✅' : '❌'} ${r.right}${r.yours && r.yours !== r.right ? `  (you: ${r.yours})` : r.yours ? '' : `  (${t.timeUp})`}`}
                </Text>
              ))}
              <Text style={styles.help}>{`${t.done} ${clock}`}</Text>
              <TouchableOpacity style={styles.button} onPress={share}>
                <Ionicons name="share-social-outline" size={20} color={COLORS.onPrimary} />
                <Text style={styles.buttonText}>Share my score</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.tabs}>
            {[['today', 'Today'], ['all', 'All time']].map(([k, label]) => (
              <TouchableOpacity key={k} style={[styles.tab, tab === k && styles.tabOn]} onPress={() => setTab(k)}>
                <Text style={[styles.tabText, tab === k && { color: COLORS.onPrimary }]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.card}>
            {!board && <ActivityIndicator color={COLORS.primary} />}
            {board && board.entries.length === 0 && <Text style={styles.help}>No scores yet. Be the first!</Text>}
            {board?.entries.map((e) => (
              <View key={e.user._id} style={[styles.row, e.me && styles.rowMe]}>
                <Text style={styles.rank}>{e.rank}</Text>
                <Avatar avatar={e.user.avatar} name={e.user.name} size={36} />
                <Text style={styles.rowName} numberOfLines={1}>{e.user.name}{e.streak > 1 ? `  🔥${e.streak}` : ''}</Text>
                <Text style={styles.rowPts}>{e.points}</Text>
              </View>
            ))}
            {board && board.myRank && !board.entries.some((e) => e.me) && (
              <Text style={styles.help}>{`Your rank: #${board.myRank} · ${board.myPoints} pts`}</Text>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  title: { flex: 1, color: COLORS.text, fontSize: 22, fontWeight: '700' },
  fire: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  card: { ...GLASS, padding: 16, gap: 12 },
  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { ...GLASS, flex: 1, paddingVertical: 12, alignItems: 'center' },
  statNum: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  statLabel: { color: COLORS.muted, fontSize: 13 },
  big: { color: COLORS.text, fontSize: 40, fontWeight: '800', textAlign: 'center' },
  question: { color: COLORS.text, fontSize: 24, fontWeight: '700' },
  help: { color: COLORS.textSecondary, fontSize: 16, lineHeight: 24 },
  notice: { color: COLORS.text, fontSize: 16, lineHeight: 24, fontWeight: '700' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { flex: 1, height: 6, borderRadius: 3, backgroundColor: COLORS.cardStrong },
  dotOn: { backgroundColor: COLORS.primary },
  track: { height: 8, borderRadius: 4, backgroundColor: COLORS.cardStrong, overflow: 'hidden' },
  fill: { height: 8 },
  choice: { borderWidth: 2, borderColor: COLORS.primary, borderRadius: 14, padding: 16, alignItems: 'center' },
  choiceText: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  button: { flexDirection: 'row', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: 14, padding: 18, alignItems: 'center' },
  buttonText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 19 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { ...GLASS, flex: 1, padding: 12, alignItems: 'center', borderRadius: 14 },
  tabOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { color: COLORS.text, fontWeight: '700', fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  rowMe: { backgroundColor: COLORS.cardStrong, borderRadius: 12, paddingHorizontal: 8 },
  rank: { width: 26, color: COLORS.muted, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  rowName: { flex: 1, color: COLORS.text, fontSize: 17 },
  rowPts: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
});
