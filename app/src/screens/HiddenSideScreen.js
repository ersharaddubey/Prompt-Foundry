import { themed } from '../utils/themed';
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { RARITY_COLOR } from '../constants/hiddenSide';
import { loadHiddenSide, checkInHiddenSide } from '../utils/hiddenSide';
import AdSlot from '../components/AdSlot';

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function HiddenSideScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const progress = await checkInHiddenSide();
      setData(progress);
    } catch {
      try {
        const progress = await loadHiddenSide();
        setData(progress);
      } catch {
        setData(null);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => {
    refresh();
  }, [refresh]));

  if (!user) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 20, paddingHorizontal: 24 }]}>
        <Text style={styles.emptyTitle}>Login required</Text>
        <Text style={styles.emptySub}>Log in to see your Hidden Side.</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => router.push('/login')}>
          <Text style={styles.primaryBtnText}>Login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const identity = data?.identity;
  const rarityColor = RARITY_COLOR[identity?.rarity] || COLORS.primary;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Your Hidden Side</Text>
        <View style={{ width: 36 }} />
      </View>

      {loading && !data ? (
        <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} />
      ) : !identity ? (
        <Text style={styles.emptySub}>Could not load identity. Pull back and try again.</Text>
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: 40 + Math.max(insets.bottom, 12),
          }}
        >
          <Text style={styles.blurb}>
            A creative personality built from small unusual choices — entertainment only, not a scientific test.
          </Text>

          <View style={[styles.card, { borderColor: rarityColor + '55' }]}>
            <LinearGradient
              colors={['#2A323C', '#14181C', '#0E1114']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cardCover}
            >
              <Text style={styles.symbol}>{identity.symbol}</Text>
            </LinearGradient>
            <View style={styles.cardBody}>
              <View style={[styles.rarityPill, { backgroundColor: rarityColor + '22', borderColor: rarityColor }]}>
                <Text style={[styles.rarityText, { color: rarityColor }]}>{identity.rarity}</Text>
              </View>
              <Text style={styles.identityName}>{identity.name}</Text>
              <Text style={styles.levelLine}>Level {data.level}</Text>
              <View style={styles.metaRow}>
                <View style={styles.metaBlock}>
                  <Text style={styles.metaLabel}>Power</Text>
                  <Text style={styles.metaValue}>{identity.power}</Text>
                </View>
                <View style={styles.metaBlock}>
                  <Text style={styles.metaLabel}>Special Ability</Text>
                  <Text style={styles.metaValue}>{identity.ability}</Text>
                </View>
              </View>
              <Text style={styles.desc}>{identity.description}</Text>
            </View>
          </View>

          <View style={styles.weekCard}>
            <Text style={styles.weekTitle}>This week (Mon → Sun)</Text>
            <Text style={styles.weekSub}>{data.daysVisitedThisWeek}/7 days · IST</Text>
            <View style={styles.weekRow}>
              {(data.weekVisits || []).map((d, i) => (
                <View key={d.date} style={styles.dayCol}>
                  <View style={[styles.dayDot, d.visited && styles.dayDotOn]}>
                    {d.visited ? (
                      <Ionicons name="checkmark" size={14} color={COLORS.onPrimary} />
                    ) : (
                      <Text style={styles.dayNum}>{DAY_LABELS[i]?.[0] || '?'}</Text>
                    )}
                  </View>
                  <Text style={styles.dayLabel}>{DAY_LABELS[i]}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.hint}>{data.nextLevelUpHint}</Text>
            {data.visitedToday ? (
              <View style={styles.checkedRow}>
                <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
                <Text style={styles.checkedText}>Today's visit is counted</Text>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.primaryBtn, checking && { opacity: 0.6 }]}
                disabled={checking}
                onPress={async () => {
                  setChecking(true);
                  try {
                    const progress = await checkInHiddenSide();
                    setData(progress);
                  } finally {
                    setChecking(false);
                  }
                }}
              >
                {checking ? (
                  <ActivityIndicator color={COLORS.onPrimary} />
                ) : (
                  <Text style={styles.primaryBtnText}>Check in today</Text>
                )}
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.rules}>
            <Text style={styles.rulesTitle}>Level rules</Text>
            <Text style={styles.ruleLine}>• Open the app / visit Hidden Side every day, Monday to Sunday → level +1 on Sunday at 8 PM (IST)</Text>
            <Text style={styles.ruleLine}>• Miss any day in the week → level stays the same</Text>
            <Text style={styles.ruleLine}>• Away the whole week (Mon–Sun) → level −1 (minimum 1)</Text>
            <Text style={styles.ruleLine}>• Your identity is fixed; the level makes the card feel more powerful</Text>
          </View>
          <AdSlot placement="hidden" />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create(themed({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 12, paddingVertical: 10,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  topTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  blurb: { color: COLORS.muted, fontSize: 13, lineHeight: 18, marginBottom: 14 },
  card: {
    borderRadius: 24, overflow: 'hidden', borderWidth: 1,
    backgroundColor: COLORS.card, marginBottom: 16,
  },
  cardCover: { height: 120, alignItems: 'center', justifyContent: 'center' },
  symbol: { fontSize: 56 },
  cardBody: { padding: 16 },
  rarityPill: {
    alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 10, borderWidth: 1, marginBottom: 8,
  },
  rarityText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  identityName: { color: COLORS.text, fontSize: 26, fontWeight: '800' },
  levelLine: { color: COLORS.primary, fontSize: 14, fontWeight: '700', marginTop: 4, marginBottom: 12 },
  metaRow: { gap: 10, marginBottom: 12 },
  metaBlock: {
    backgroundColor: COLORS.cardStrong, borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: COLORS.border,
  },
  metaLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '700', marginBottom: 4 },
  metaValue: { color: COLORS.text, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  desc: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 21 },
  weekCard: {
    backgroundColor: COLORS.card, borderRadius: 18, padding: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 16,
  },
  weekTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  weekSub: { color: COLORS.muted, fontSize: 12, marginTop: 2, marginBottom: 14 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  dayCol: { alignItems: 'center', gap: 6 },
  dayDot: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.cardStrong, borderWidth: 1, borderColor: COLORS.border,
  },
  dayDotOn: { backgroundColor: COLORS.success, borderColor: COLORS.success },
  dayNum: { color: COLORS.muted, fontSize: 12, fontWeight: '700' },
  dayLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '600' },
  hint: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 17, marginBottom: 12 },
  checkedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkedText: { color: COLORS.success, fontSize: 14, fontWeight: '600' },
  primaryBtn: {
    backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 15 },
  rules: {
    backgroundColor: COLORS.cardStrong, borderRadius: 16, padding: 14,
    borderWidth: 1, borderColor: COLORS.border,
  },
  rulesTitle: { color: COLORS.text, fontSize: 14, fontWeight: '800', marginBottom: 8 },
  ruleLine: { color: COLORS.muted, fontSize: 12, lineHeight: 18, marginBottom: 4 },
  emptyTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  emptySub: { color: COLORS.muted, fontSize: 14, textAlign: 'center', marginTop: 8, marginBottom: 20 },
}));
