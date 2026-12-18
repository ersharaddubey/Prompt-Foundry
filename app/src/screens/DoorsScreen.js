import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, ScrollView, TouchableOpacity, View, KeyboardAvoidingView, Platform, Share, TextInput } from 'react-native';
import { Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../constants/config';
import { useAuth } from '../context/AuthContext';
import { doorsFor, doorText } from '../constants/doorChallenges';
import { CHALLENGE_LANGUAGES, useChallengeLang } from '../utils/challengeLang';
import { DAY, PENALTY, completeDoor, loadProgress, openNextDoor, milestoneLabel, shareRecover, claimDailyBonus } from '../utils/doorProgress';
import BlueTickCard from '../components/BlueTickCard';
import { showInterstitial } from '../utils/appaloo';
import { COPY } from '../constants/doorsCopy';
import { styles } from '../constants/doorsStyles';

export default function DoorsScreen() {
  const router = useRouter();
  const { team: teamParam } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState(null);
  const { user } = useAuth();
  const doors = doorsFor(user?._id || 'guest');
  const [progress, setProgress] = useState({ opened: 0, lastAt: 0, completed: false, streak: 0 });
  const [busy, setBusy] = useState(false);
  const [milestone, setMilestone] = useState(null);
  const [sharing, setSharing] = useState(false);
  const savingRef = React.useRef(false);
  const open = progress.opened;
  const pending = !!progress.pending;
  const [answer, setAnswer] = useState('');
  const [wrong, setWrong] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const { lang, chosen, choose: chooseLang, reload } = useChallengeLang();
  const [pickingLang, setPickingLang] = useState(false);
  const t = COPY[lang] || COPY.en;
  const hoursLeft = Math.max(1, Math.ceil((progress.lastAt + DAY - Date.now()) / 3600000));
  const isTeam = progress?.mode === 'team' && progress?.team;

  useFocusEffect(useCallback(() => {
    reload();
    if (user?._id) loadProgress().then(setProgress).catch(() => {});
  }, [user?._id, reload]));

  useEffect(() => {
    if (!selected || seconds <= 0) return undefined;
    const id = setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [selected, seconds]);

  const wantsTeam = teamParam === '1' || teamParam === 1;

  const unlock = async (door) => {
    if (!user) return router.push('/login');
    // Team se aaye ho par active squad nahi: pehle squad create/join karo.
    if (wantsTeam && !isTeam) return router.push('/team-hub');
    if (busy) return;
    setBusy(true);
    try {
      const ad = await showInterstitial();
      if (!ad?.success && !__DEV__) {
        Alert.alert('Ad not available', 'Please try again in a moment.');
        return;
      }
      const next = await openNextDoor();
      setProgress(next);
      show(door);
    } catch (e) {
      Alert.alert('Could not open the door', e.response?.data?.message || e.message);
    } finally {
      setBusy(false);
    }
  };

  const show = (door) => {
    setAnswer('');
    setWrong(false);
    setWrongCount(0);
    setSeconds(door.memorise ? 5 : door.type === '10 Second Answer' ? 10 : 0);
    setSelected(door);
  };

  const finish = async () => {
    if (savingRef.current || !selected) return;
    savingRef.current = true;
    try {
      const next = await completeDoor(user._id, selected.day);
      if (!next) return;
      setProgress(next);
      setSelected(null);
      if (next.milestoneJustHit) setMilestone(next.milestoneJustHit);
      else Alert.alert('Task complete!', next.completed ? 'Blue tick unlocked.' : (next.mode === 'team' ? 'Team advanced to next door.' : 'Progress saved.'));
    } catch (e) {
      const status = e.status || e.response?.status;
      const msg = e.response?.data?.message || e.message || 'Could not save';
      Alert.alert(
        status === 404 ? 'Server not updated' : 'Could not save',
        status === 404
          ? 'API pe naya code deploy karo (Vercel redeploy), phir Start over dabao.'
          : msg
      );
    } finally {
      savingRef.current = false;
    }
  };

  const choose = (choice) => {
    if (choice === selected.answer) return finish();
    setWrong(true);
    setWrongCount((n) => n + 1);
  };
  const current = pending && selected?.day === open;
  const timed = selected?.type === '10 Second Answer';
  const memorising = current && !!selected.memorise && seconds > 0;
  const timeUp = current && timed && seconds <= 0;
  const doneCount = pending ? Math.max(0, open - 1) : open;
  const hint = progress.completed ? t.allDone
    : progress.softWarning && t.softWarn ? t.softWarn(hoursLeft)
    : pending ? t.pending(open, PENALTY, hoursLeft)
    : open ? t.openNext(hoursLeft, PENALTY)
    : t.first;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>{isTeam ? 'Team Blue Tick' : 'Blue Tick Challenge'}</Text>
        {progress.completed && <Ionicons name="checkmark-circle" size={20} color="#1D9BF0" />}
        {busy && <ActivityIndicator color={COLORS.primary} />}
        <Text style={styles.count}>{`${doneCount}/100 done`}</Text>
      </View>

      <BlueTickCard
        progress={progress}
        user={user}
        sharing={sharing}
        setSharing={setSharing}
        onProgress={setProgress}
        forceTeamOpen={teamParam === '1' || teamParam === 1}
        onRecovered={async (platform) => {
          try {
            const next = await shareRecover(platform);
            setProgress(next);
            if (next.mode === 'team' && next.team?.shareRecover) {
              const sr = next.team.shareRecover;
              if (next.recoverableDays < (progress.recoverableDays || 0)) {
                Alert.alert('Team recovered!', `+${PENALTY} doors · whole squad shared.`);
              } else {
                Alert.alert(
                  'Share counted',
                  `${sr.have}/${sr.need} members shared. Waiting: ${(sr.waitingNames || []).join(', ') || 'none'}.`
                );
              }
            } else {
              Alert.alert('Recovered!', `+${PENALTY} doors reopened · 1 day fixed via ${platform}.`);
            }
          } catch (e) {
            Alert.alert('Could not recover', e.response?.data?.message || e.message);
          }
        }}
      />

      {wantsTeam && !isTeam && (
        <TouchableOpacity
          style={{ marginHorizontal: 16, marginBottom: 8, borderWidth: 1, borderColor: COLORS.primary, borderRadius: 12, padding: 12, alignItems: 'center' }}
          onPress={() => router.push('/team-hub')}
        >
          <Text style={{ color: COLORS.primary, fontWeight: '800' }}>👥 Play as a team — create or join a squad first</Text>
        </TouchableOpacity>
      )}
      {isTeam && (
        <Text style={{ color: COLORS.primary, fontWeight: '800', paddingHorizontal: 16, paddingBottom: 6 }}>
          ▶ Playing for squad “{progress.team.name}” · shared progress
        </Text>
      )}

      {progress.softWarning && (
        <Text style={{ color: '#F59E0B', fontWeight: '700', paddingHorizontal: 16, paddingBottom: 6 }}>⚠ Soft warning — come back today so doors stay open</Text>
      )}

      <View style={styles.track}><View style={[styles.fill, { width: `${doneCount}%` }]} /></View>
      <Text style={styles.hint}>{hint}</Text>

      {progress.bonusAvailable !== false && (
        <TouchableOpacity
          style={{ marginHorizontal: 16, marginBottom: 8, borderWidth: 1, borderColor: COLORS.primary, borderRadius: 12, padding: 12, alignItems: 'center' }}
          disabled={busy}
          onPress={async () => {
            try {
              setBusy(true);
              const next = await claimDailyBonus();
              setProgress(next);
              Alert.alert('Daily bonus!', isTeam || next.mode === 'team' ? '+1 team freeze stick and 1h ad-free for everyone.' : '+1 freeze stick and 1 hour ad-free.');
            } catch (e) {
              Alert.alert('Bonus', e.response?.data?.message || e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Text style={{ color: COLORS.primary, fontWeight: '800' }}>🎁 Claim daily bonus</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity style={styles.rulesToggle} onPress={() => router.push('/team-hub')}>
        <Ionicons name="information-circle-outline" size={18} color={COLORS.primary} />
        <Text style={styles.count}>Rules & Team → Team Hub</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.rulesToggle} onPress={() => setPickingLang(true)}>
        <Ionicons name="language-outline" size={18} color={COLORS.primary} />
        <Text style={styles.count}>Language: {CHALLENGE_LANGUAGES.find((l) => l.code === lang)?.label}</Text>
      </TouchableOpacity>

      <Modal visible={pickingLang || !chosen} transparent animationType="fade" onRequestClose={() => { if (!chosen) chooseLang('hg'); setPickingLang(false); }}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { padding: 20, gap: 14, paddingBottom: insets.bottom + 20 }]}>
            <Text style={styles.challenge}>Which language are you comfortable in?</Text>
            {CHALLENGE_LANGUAGES.map((l) => (
              <TouchableOpacity key={l.code} style={styles.choice} onPress={() => { chooseLang(l.code); setPickingLang(false); }}>
                <Text style={styles.choiceText}>{l.label}{l.code === 'hg' ? ' (Default)' : ''}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      <FlatList
        data={doors}
        numColumns={3}
        keyExtractor={(d) => String(d.day)}
        contentContainerStyle={{ padding: 10, paddingBottom: insets.bottom + 20 }}
        renderItem={({ item }) => {
          const locked = item.day > (pending ? open : open + 1);
          const today = !pending && item.day === open + 1;
          const todo = pending && item.day === open;
          const mile = item.day % 10 === 0;
          return (
            <TouchableOpacity
              style={[styles.door, (today || todo) && styles.today, locked && styles.locked]}
              disabled={locked || busy}
              onPress={() => (today ? unlock(item) : show(item))}
            >
              <Ionicons name={todo ? 'create' : today ? 'play' : locked ? (mile ? 'gift' : 'lock-closed') : item.icon} size={22} color={today || todo ? COLORS.onPrimary : COLORS.primary} />
              <Text style={[styles.day, (today || todo) && { color: COLORS.onPrimary }]}>{item.day}</Text>
            </TouchableOpacity>
          );
        }}
      />

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          {selected && (
            <ScrollView style={styles.sheet} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: insets.bottom + 20 }}>
              <Text style={styles.help}>Door {selected.day} · {selected.type}</Text>
              <Text style={styles.challenge}>{doorText(selected, lang)}</Text>
              {!current && <Text style={styles.help}>✅ {t.complete}</Text>}
              {memorising && <Text style={styles.challenge}>{t.memorise} {selected.memorise}</Text>}
              {current && selected.choices && !memorising && (
                timeUp ? (
                  <TouchableOpacity style={styles.button} onPress={() => setSeconds(10)}>
                    <Text style={styles.buttonText}>{t.timeUp}</Text>
                  </TouchableOpacity>
                ) : (
                  <>
                    <Text style={styles.help}>{timed ? t.seconds(seconds) : t.tap}</Text>
                    {selected.choices.map((c) => (
                      <TouchableOpacity key={c} style={styles.choice} onPress={() => choose(c)}>
                        <Text style={styles.choiceText}>{c}</Text>
                      </TouchableOpacity>
                    ))}
                    {wrong && <Text style={styles.help}>{t.retry}</Text>}
                    {wrongCount >= 2 && selected?.answer && (
                      <Text style={[styles.help, { color: COLORS.primary }]}>
                        Hint: starts with “{String(selected.answer).charAt(0)}” · {String(selected.answer).length} letters
                      </Text>
                    )}
                  </>
                )
              )}
              {current && !selected.choices && (
                <>
                  <Text style={styles.help}>{t.write}</Text>
                  <TextInput style={styles.input} value={answer} onChangeText={setAnswer} multiline />
                  <TouchableOpacity style={[styles.button, answer.trim().length < 10 && { opacity: 0.5 }]} disabled={answer.trim().length < 10} onPress={finish}>
                    <Text style={styles.buttonText}>Done</Text>
                  </TouchableOpacity>
                </>
              )}
              <TouchableOpacity onPress={() => setSelected(null)}>
                <Text style={styles.close}>Close</Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={!!milestone} transparent animationType="fade" onRequestClose={() => setMilestone(null)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { padding: 24, gap: 12, alignItems: 'center', margin: 24 }]}>
            <Text style={{ fontSize: 40 }}>{milestone === 100 ? '🎉✅' : '🎊'}</Text>
            <Text style={{ fontSize: 22 }}>✨ 🎈 🎉 ✨ 🎈</Text>
            <Text style={styles.challenge}>Milestone!</Text>
            <Text style={styles.help}>{milestoneLabel(milestone)}</Text>
            <Text style={[styles.help, { textAlign: 'center' }]}>Ad-free time unlocked for this milestone.</Text>
            {milestone === 100 && (
              <TouchableOpacity style={styles.button} onPress={() => Share.share({ message: `${user?.name || 'I'} earned the Prompt Foundry Blue Tick ✅` }).catch(() => {})}>
                <Text style={styles.buttonText}>Share blue tick</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.button} onPress={() => setMilestone(null)}>
              <Text style={styles.buttonText}>Continue</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}
