import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, ScrollView, StyleSheet, TouchableOpacity, View, KeyboardAvoidingView, Platform } from 'react-native';
import { Text, TextInput } from '../i18n/components';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, GLASS } from '../constants/config';
import { useAuth } from '../context/AuthContext';
import { doorsFor, doorText } from '../constants/doorChallenges';
import { useLang } from '../i18n';
import { DAY, PENALTY, completeDoor, loadProgress, openNextDoor } from '../utils/doorProgress';
import { showInterstitial } from '../utils/appaloo';

const RULES = [
  'Tap the door with the play icon. An ad is shown and the door opens.',
  'Doors open one by one. Finish a door\'s task to unlock the next one.',
  'Every task is done right here. No image generation needed.',
  'You do not need to click the ad.',
  'If you open or finish no door for 24 hours, 5 opened doors close.',
  'Every further 24 hours without progress closes 5 more.',
  'Open doors can be viewed again without an ad.',
  'Finish all 100 doors to get the blue tick. After that, no door closes.',
];

export default function DoorsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState(null);
  const { user } = useAuth();
  const doors = doorsFor(user?._id || 'guest');
  const [progress, setProgress] = useState({ opened: 0, lastAt: 0, completed: false });
  const [busy, setBusy] = useState(false);
  const [showRules, setShowRules] = useState(null); // null: show only to new players
  const open = progress.opened;
  const pending = !!progress.pending;
  const [answer, setAnswer] = useState('');
  const [wrong, setWrong] = useState(false);
  const [seconds, setSeconds] = useState(0); // countdown for timed / memory doors
  const lang = useLang();
  const hoursLeft = Math.max(1, Math.ceil((progress.lastAt + DAY - Date.now()) / 3600000));

  useFocusEffect(useCallback(() => {
    if (user?._id) loadProgress(user._id).then(setProgress).catch(() => {});
  }, [user?._id]));

  useEffect(() => {
    if (!selected || seconds <= 0) return undefined;
    const t = setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [selected, seconds]);

  const unlock = async (door) => {
    if (!user) return router.push('/login');
    setBusy(true);
    try {
      const ad = await showInterstitial();
      // Expo Go has no ad SDK, so development builds skip the check.
      if (!ad?.success && !__DEV__) {
        Alert.alert('Ad not available', 'Please try again in a moment.');
        return;
      }
      const next = await openNextDoor(user._id);
      setProgress(next);
      show(door);
    } catch (e) {
      Alert.alert('Could not open the door', e.message);
    } finally {
      setBusy(false);
    }
  };

  const show = (door) => {
    setAnswer('');
    setWrong(false);
    setSeconds(door.memorise ? 5 : door.type === '10 Second Answer' ? 10 : 0);
    setSelected(door);
  };

  const finish = async () => {
    try {
      const next = await completeDoor(user._id, selected.day);
      if (!next) return;
      setProgress(next);
      setSelected(null);
      Alert.alert('Task complete!', next.opened === 100 ? 'Blue tick unlocked.' : `Door ${next.opened + 1} is now ready.`);
    } catch (e) {
      Alert.alert('Could not save', e.message);
    }
  };

  const choose = (choice) => (choice === selected.answer ? finish() : setWrong(true));

  const current = pending && selected?.day === open;
  const timed = selected?.type === '10 Second Answer';
  const memorising = current && !!selected.memorise && seconds > 0;
  const timeUp = current && timed && seconds <= 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Blue Tick Challenge</Text>
        {progress.completed && <Ionicons name="checkmark-circle" size={20} color="#1D9BF0" />}
        {busy && <ActivityIndicator color={COLORS.primary} />}
        <Text style={styles.count}>{`${pending ? open - 1 : open}/100 done`}</Text>
      </View>

      <View style={styles.track}><View style={[styles.fill, { width: `${pending ? open - 1 : open}%` }]} /></View>
      <Text style={styles.hint}>
        {progress.completed ? 'All 100 done. Your blue tick is yours to keep.'
          : pending ? `Finish door ${open}’s task to unlock the next. ${PENALTY} doors close in ${hoursLeft}h.`
          : open ? `Open a new door within ${hoursLeft}h or ${PENALTY} doors close.`
            : 'Watch an ad to open your first door.'}
      </Text>

      <TouchableOpacity style={styles.rulesToggle} onPress={() => setShowRules(!(showRules ?? open === 0))}>
        <Ionicons name="information-circle-outline" size={18} color={COLORS.primary} />
        <Text style={styles.count}>{(showRules ?? open === 0) ? 'Hide rules' : 'How it works'}</Text>
      </TouchableOpacity>

      <FlatList
        ListHeaderComponent={(showRules ?? open === 0) ? (
          <View style={styles.rules}>
            {RULES.map((rule, i) => <Text key={rule} style={styles.rule}>{i + 1}. {rule}</Text>)}
          </View>
        ) : null}
        data={doors}
        numColumns={3}
        keyExtractor={(d) => String(d.day)}
        contentContainerStyle={{ padding: 10, paddingBottom: insets.bottom + 20 }}
        renderItem={({ item }) => {
          const locked = item.day > (pending ? open : open + 1);
          const today = !pending && item.day === open + 1;
          const todo = pending && item.day === open;
          const milestone = item.day % 10 === 0;
          return (
            <TouchableOpacity
              style={[styles.door, (today || todo) && styles.today, locked && styles.locked]}
              disabled={locked || busy}
              onPress={() => (today ? unlock(item) : show(item))}
            >
              <Ionicons name={todo ? 'create' : today ? 'play' : locked ? (milestone ? 'gift' : 'lock-closed') : item.icon} size={22} color={today || todo ? COLORS.onPrimary : COLORS.primary} />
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

              {!current && <Text style={styles.help}>✅ This task is complete.</Text>}

              {memorising && <Text style={styles.challenge}>Memorise this: {selected.memorise}</Text>}

              {current && selected.choices && !memorising && (
                timeUp ? (
                  <TouchableOpacity style={styles.button} onPress={() => setSeconds(10)}>
                    <Text style={styles.buttonText}>Time's up. Tap to try again.</Text>
                  </TouchableOpacity>
                ) : (
                  <>
                    <Text style={styles.help}>{timed ? `${seconds} seconds left` : 'Tap the right answer.'}</Text>
                    {selected.choices.map((c) => (
                      <TouchableOpacity key={c} style={styles.choice} onPress={() => choose(c)} accessibilityRole="button">
                        <Text style={styles.choiceText}>{c}</Text>
                      </TouchableOpacity>
                    ))}
                    {wrong && <Text style={styles.help} accessibilityLiveRegion="polite">Try again.</Text>}
                  </>
                )
              )}

              {current && !selected.choices && (
                <>
                  <Text style={styles.help}>Write or speak your answer (keyboard 🎤).</Text>
                  <TextInput style={styles.input} value={answer} onChangeText={setAnswer} multiline accessibilityLabel="Your answer" />
                  <TouchableOpacity style={[styles.button, answer.trim().length < 10 && styles.locked]} disabled={answer.trim().length < 10} onPress={finish}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  title: { flex: 1, color: COLORS.text, fontSize: 22, fontWeight: '700' },
  count: { color: COLORS.muted, fontSize: 15 },
  track: { height: 8, marginHorizontal: 16, borderRadius: 4, backgroundColor: COLORS.cardStrong, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: COLORS.primary },
  rulesToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingBottom: 6 },
  rules: { ...GLASS, margin: 6, padding: 14, gap: 8 },
  rule: { color: COLORS.textSecondary, fontSize: 16, lineHeight: 24 },
  hint: { color: COLORS.textSecondary, fontSize: 16, paddingHorizontal: 16, paddingVertical: 8 },
  door: { ...GLASS, width: '30.3%', margin: '1.5%', aspectRatio: 0.75, borderTopLeftRadius: 40, borderTopRightRadius: 40, alignItems: 'center', justifyContent: 'center', gap: 6 },
  today: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  locked: { opacity: 0.4 },
  day: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { ...GLASS, flexGrow: 0, maxHeight: '90%' },
  challenge: { color: COLORS.text, fontSize: 24, fontWeight: '700' },
  help: { color: COLORS.textSecondary, fontSize: 17, lineHeight: 25 },
  choice: { borderWidth: 2, borderColor: COLORS.primary, borderRadius: 14, padding: 16, alignItems: 'center' },
  choiceText: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  input: { borderWidth: 2, borderColor: COLORS.primary, borderRadius: 14, padding: 14, minHeight: 90, color: COLORS.text, fontSize: 18, textAlignVertical: 'top' },
  button: { backgroundColor: COLORS.primary, borderRadius: 14, padding: 18, alignItems: 'center' },
  buttonText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 19 },
  close: { color: COLORS.textSecondary, textAlign: 'center', padding: 12, fontSize: 16 },
});
