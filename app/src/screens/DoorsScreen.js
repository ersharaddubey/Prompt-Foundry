import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, GLASS } from '../constants/config';
import { useAuth } from '../context/AuthContext';
import { doorsFor, riddleChoices } from '../constants/doorChallenges';
import { DAY, PENALTY, completeDoor, loadProgress, openNextDoor } from '../utils/doorProgress';
import { showInterstitial } from '../utils/appaloo';

// These tasks are finished by making an image; Riddle, Story and Upgrade are done on this screen.
const IMAGE_TYPES = ['Future', 'Rule', 'Mix', 'Golden'];

const RULES = [
  'Tap the door with the play icon. An ad is shown and the door opens.',
  'Doors open one by one. Finish a door\'s task to unlock the next one.',
  'Some tasks are done right here; others need an image from the Generate screen.',
  'You do not need to click the ad.',
  'If you open or finish no door for 24 hours, 5 opened doors close.',
  'Every further 24 hours without progress closes 5 more.',
  'Open doors can be viewed again without an ad.',
  'Finish all 100 doors to get the blue tick. After that, no door closes.',
  'Progress is saved on this phone. Removing the app may erase it.',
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
  const [writeInstead, setWriteInstead] = useState(false);
  const hoursLeft = Math.max(1, Math.ceil((progress.lastAt + DAY - Date.now()) / 3600000));

  useFocusEffect(useCallback(() => {
    if (user?._id) loadProgress(user._id).then(setProgress).catch(() => {});
  }, [user?._id]));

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
    setWriteInstead(false);
    setSelected(door);
  };

  const finish = async () => {
    try {
      const next = await completeDoor(user._id, selected.day);
      if (!next) return;
      setProgress(next);
      setSelected(null);
      Alert.alert('Shabash! Task complete', next.opened === 100 ? 'Blue tick unlocked.' : `Door ${next.opened + 1} is now ready.`);
    } catch (e) {
      Alert.alert('Could not save', e.message);
    }
  };

  const choose = (choice) => (choice === riddleChoices(selected.title).answer ? finish() : setWrong(true));

  const start = () => {
    const { day, title } = selected;
    setSelected(null);
    router.push({ pathname: '/(tabs)/generate', params: { prompt: `${title}, detailed colourful illustration`, door: String(day), task: title } });
  };

  const current = pending && selected?.day === open;
  const isImage = IMAGE_TYPES.includes(selected?.type);
  const writing = current && (writeInstead || selected.type === 'Story' || selected.type === 'Upgrade');

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Blue Tick Challenge</Text>
        {progress.completed && <Ionicons name="checkmark-circle" size={20} color="#1D9BF0" />}
        {busy && <ActivityIndicator color={COLORS.primary} />}
        <Text style={styles.count}>{pending ? open - 1 : open}/100 done</Text>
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
              <Text style={styles.challenge}>{selected.title}</Text>

              {!current && <Text style={styles.help}>✅ Ye task poora ho chuka hai. Done.</Text>}

              {current && selected.type === 'Riddle' && !writeInstead && (
                <>
                  <Text style={styles.help}>Sahi jawab par tap karein. Tap the right answer.</Text>
                  {riddleChoices(selected.title).choices.map((c) => (
                    <TouchableOpacity key={c} style={styles.choice} onPress={() => choose(c)} accessibilityRole="button">
                      <Text style={styles.choiceText}>{c}</Text>
                    </TouchableOpacity>
                  ))}
                  {wrong && <Text style={styles.help} accessibilityLiveRegion="polite">Dobara koshish karein. Try again.</Text>}
                </>
              )}

              {writing && (
                <>
                  <Text style={styles.help}>Apna vichaar ek line me likhein, ya keyboard ka 🎤 dabakar bolein. Write or speak one line.</Text>
                  <TextInput style={styles.input} value={answer} onChangeText={setAnswer} multiline accessibilityLabel="Your answer" />
                  <TouchableOpacity style={[styles.button, answer.trim().length < 10 && styles.locked]} disabled={answer.trim().length < 10} onPress={finish}>
                    <Text style={styles.buttonText}>Ho gaya (Done)</Text>
                  </TouchableOpacity>
                </>
              )}

              {current && isImage && !writeInstead && (
                <>
                  <Text style={styles.help}>Prompt pehle se bhara milega. Generate dabakar koi generator chunein, phir page ke neeche wala import button dabayein.</Text>
                  <TouchableOpacity style={styles.button} onPress={start}>
                    <Text style={styles.buttonText}>Start challenge</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setWriteInstead(true)}>
                    <Text style={styles.close}>Image nahi ban rahi? Likh kar poora karein</Text>
                  </TouchableOpacity>
                </>
              )}

              <TouchableOpacity onPress={() => setSelected(null)}>
                <Text style={styles.close}>Close (band karein)</Text>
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
