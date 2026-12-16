import React, { useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, GLASS } from '../constants/config';
import { useAuth } from '../context/AuthContext';
import { doorsFor, openDoorCount } from '../constants/doorChallenges';

export default function DoorsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState(null);
  const open = openDoorCount();
  const { user } = useAuth();
  const doors = doorsFor(user?._id || 'guest');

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
        <Text style={styles.title}>100 Doors</Text>
        <Text style={styles.count}>{open}/100 open</Text>
      </View>

      <FlatList
        data={doors}
        numColumns={4}
        keyExtractor={(d) => String(d.day)}
        contentContainerStyle={{ padding: 10, paddingBottom: insets.bottom + 20 }}
        renderItem={({ item }) => {
          const locked = item.day > open;
          const today = item.day === open;
          return (
            <TouchableOpacity
              style={[styles.door, today && styles.today, locked && styles.locked]}
              disabled={locked}
              onPress={() => setSelected(item)}
            >
              <Ionicons name={locked ? 'lock-closed' : 'help'} size={22} color={today ? COLORS.onPrimary : COLORS.primary} />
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
