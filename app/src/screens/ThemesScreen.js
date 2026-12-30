import { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, GLASS } from '../constants/config';
import { GAME_THEMES, SQUADS_PER_THEME, isUnlocked, loadGameTheme, saveGameTheme } from '../constants/gameThemes';
import { loadThemeProgress, reportGroupActivity } from '../utils/doorProgress';
import AdSlot from '../components/AdSlot';

export default function ThemesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [played, setPlayed] = useState(null);
  const [selected, setSelected] = useState('classic');
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    loadGameTheme().then((t) => setSelected(t?.id || 'classic'));
    setError('');
    loadThemeProgress()
      .then((d) => setPlayed(d.playedSquads))
      .catch((e) => setError(e.message));
  }, []));

  const choose = (id) => saveGameTheme(id).then(() => { if (id !== selected) reportGroupActivity('theme', GAME_THEMES.find((t) => t.id === id)?.name); setSelected(id); }).catch(() => setError('Theme save nahi hua'));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12 }}>
      <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={24} color={COLORS.text} />
      </TouchableOpacity>
      <Text style={styles.title}>Themes</Text>
      <Text style={styles.hint}>
        Apne {SQUADS_PER_THEME} alag group banao aur har group me kam se kam 1 aur member jodkar 1 game khelo. Ek naya theme khulega.
      </Text>
      {played !== null && <Text style={styles.hint}>Game khel chuke group: {played}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}
      {GAME_THEMES.map((t, i) => {
        const open = isUnlocked(i, played || 0);
        const need = i * SQUADS_PER_THEME - (played || 0);
        return (
          <TouchableOpacity key={t.id} style={[styles.row, !open && { opacity: 0.5 }]} disabled={!open} onPress={() => choose(t.id)}>
            <View style={[styles.swatch, { backgroundColor: t.board, borderColor: t.accent }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{t.name}</Text>
              <Text style={styles.meta}>{open ? (selected === t.id ? 'Selected' : 'Open') : `${need} aur group chahiye`}</Text>
            </View>
            <Ionicons name={!open ? 'lock-closed' : selected === t.id ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={COLORS.primary} />
          </TouchableOpacity>
        );
      })}
      <AdSlot placement="themes" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '800', marginVertical: 10 },
  hint: { color: COLORS.muted, marginBottom: 8 },
  error: { color: COLORS.danger, marginBottom: 8 },
  row: { ...GLASS, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginTop: 10 },
  swatch: { width: 44, height: 44, borderRadius: 10, borderWidth: 3 },
  name: { color: COLORS.text, fontWeight: '800', fontSize: 16 },
  meta: { color: COLORS.muted, fontSize: 12 },
});
