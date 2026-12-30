import { themed } from '../utils/themed';
import { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { reloadAppAsync } from 'expo';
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
  const [bonus, setBonus] = useState(0);
  const [selected, setSelected] = useState('classic');
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    loadGameTheme().then((t) => setSelected(t?.id || 'classic'));
    setError('');
    loadThemeProgress()
      .then((d) => { setPlayed(d.playedSquads); setBonus(d.bonusThemes || 0); })
      .catch((e) => setError(e.message));
  }, []));

  const choose = (id) => saveGameTheme(id).then(() => { if (id !== selected) reportGroupActivity('theme', GAME_THEMES.find((t) => t.id === id)?.name); setSelected(id); return reloadAppAsync(); }).catch(() => setError('Couldn’t save the theme'));

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12 }}
      data={GAME_THEMES}
      keyExtractor={(t) => t.id}
      extraData={[played, bonus, selected]}
      ListFooterComponent={<AdSlot placement="themes" />}
      ListHeaderComponent={(
        <View>
      <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={24} color={COLORS.text} />
      </TouchableOpacity>
      <Text style={styles.title}>Themes</Text>
      <Text style={styles.hint}>
        Create {SQUADS_PER_THEME} separate groups, add at least 1 other member to each and play 1 game. A new theme will unlock. You can also redeem 5 reward points (5 ads) for a theme.
      </Text>
      {played !== null && <Text style={styles.hint}>Groups played: {played}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}
        </View>
      )}
      renderItem={({ item: t, index: i }) => {
        const open = isUnlocked(i, (played || 0) + bonus * SQUADS_PER_THEME);
        const need = (i - bonus) * SQUADS_PER_THEME - (played || 0);
        return (
          <TouchableOpacity style={[styles.row, !open && { opacity: 0.5 }]} disabled={!open} onPress={() => choose(t.id)}>
            <View style={[styles.swatch, { backgroundColor: t.bg, borderColor: t.accent, borderRadius: t.style === 'neon' ? 6 : t.style === 'clay' ? 22 : 14 }]}>
              <View style={[styles.dot, { backgroundColor: t.glow[0] || t.board }]} />
              <View style={[styles.dot, { backgroundColor: t.glow[1] || t.accent }]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{t.name}</Text>
              <Text style={styles.meta}>{open ? (selected === t.id ? 'Selected' : 'Open') : `${need} more groups needed`}</Text>
            </View>
            <Ionicons name={!open ? 'lock-closed' : selected === t.id ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={COLORS.primary} />
          </TouchableOpacity>
        );
      }}
    />
  );
}

const styles = StyleSheet.create(themed({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '800', marginVertical: 10 },
  hint: { color: COLORS.muted, marginBottom: 8 },
  error: { color: COLORS.danger, marginBottom: 8 },
  row: { ...GLASS, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginTop: 10 },
  swatch: { width: 44, height: 44, borderWidth: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  name: { color: COLORS.text, fontWeight: '800', fontSize: 16 },
  meta: { color: COLORS.muted, fontSize: 12 },
}));
