import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, GLASS } from '../constants/config';
import { useAuth } from '../context/AuthContext';
import { doorsFor } from '../constants/doorChallenges';
import { DAY, PENALTY, loadProgress, openNextDoor } from '../utils/doorProgress';
import { showInterstitial } from '../utils/appaloo';

const RULES = [
  'Tap the door with the play icon. An ad is shown and the door opens.',
  'Doors open one by one. You cannot skip a door.',
  'You do not need to click the ad.',
  'If you open no new door for 24 hours, 5 opened doors close.',
  'Every further 24 hours without a new door closes 5 more.',
  'Open doors can be viewed again without an ad.',
  'Open all 100 doors to get the blue tick. After that, no door closes.',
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
      setSelected(door);
      if (next.opened === 100) Alert.alert('Blue tick unlocked', 'You opened all 100 doors.');
    } catch (e) {
      Alert.alert('Could not open the door', e.message);
    } finally {
      setBusy(false);
    }
  };

  const start = () => {
    const { type, title } = selected;
    const prompt = type === 'Riddle' || type === 'Upgrade' || type === 'Story' ? '' : title;
    setSelected(null);
    router.push({ pathname: '/(tabs)/generate', params: { prompt } });
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title}>Blue Tick Challenge</Text>
        {progress.completed && <Ionicons name="checkmark-circle" size={20} color="#1D9BF0" />}
        {busy && <ActivityIndicator color={COLORS.primary} />}
        <Text style={styles.count}>{open}/100 open</Text>
      </View>

      <View style={styles.track}><View style={[styles.fill, { width: `${open}%` }]} /></View>
      <Text style={styles.hint}>
        {progress.completed ? 'All 100 done. Your blue tick is yours to keep.'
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
        numColumns={4}
        keyExtractor={(d) => String(d.day)}
        contentContainerStyle={{ padding: 10, paddingBottom: insets.bottom + 20 }}
        renderItem={({ item }) => {
          const locked = item.day > open + 1;
          const today = item.day === open + 1;
          const milestone = item.day % 10 === 0;
          return (
            <TouchableOpacity
              style={[styles.door, today && styles.today, locked && styles.locked]}
              disabled={locked || busy}
              onPress={() => (today ? unlock(item) : setSelected(item))}
            >
              <Ionicons name={today ? 'play' : locked ? (milestone ? 'gift' : 'lock-closed') : item.icon} size={22} color={today ? COLORS.onPrimary : COLORS.primary} />
              <Text style={[styles.day, today && { color: COLORS.onPrimary }]}>{item.day}</Text>
            </TouchableOpacity>
          );
        }}
      />

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.backdrop}>
          {selected && (
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
              <Text style={styles.count}>Door {selected.day} · {selected.type}</Text>
              <Text style={styles.challenge}>{selected.title}</Text>
              <TouchableOpacity style={styles.button} onPress={start}>
                <Text style={styles.buttonText}>Start challenge</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setSelected(null)}>
                <Text style={styles.close}>Close</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  title: { flex: 1, color: COLORS.text, fontSize: 22, fontWeight: '700' },
  count: { color: COLORS.muted, fontSize: 13 },
  track: { height: 8, marginHorizontal: 16, borderRadius: 4, backgroundColor: COLORS.cardStrong, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: COLORS.primary },
  rulesToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingBottom: 6 },
  rules: { ...GLASS, margin: 6, padding: 14, gap: 8 },
  rule: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 19 },
  hint: { color: COLORS.textSecondary, fontSize: 13, paddingHorizontal: 16, paddingVertical: 8 },
  door: { ...GLASS, width: '22%', margin: '1.5%', aspectRatio: 0.75, borderTopLeftRadius: 40, borderTopRightRadius: 40, alignItems: 'center', justifyContent: 'center', gap: 6 },
  today: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  locked: { opacity: 0.4 },
  day: { color: COLORS.text, fontWeight: '700' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { ...GLASS, padding: 20, gap: 14 },
  challenge: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  button: { backgroundColor: COLORS.primary, borderRadius: 14, padding: 15, alignItems: 'center' },
  buttonText: { color: COLORS.onPrimary, fontWeight: '700' },
  close: { color: COLORS.textSecondary, textAlign: 'center', padding: 6 },
});
