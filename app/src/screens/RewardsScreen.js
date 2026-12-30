import { themed } from '../utils/themed';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Shine from '../components/Shine';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { adFreeMsLeft } from '../utils/adFree';
import { watchForReward } from '../utils/rewardedAds';

const GOLD = '#E8C47A';
const GOLD_SOFT = '#F5E6C8';
const GOLD_DEEP = '#A67C2D';

// id, title, where it is used, icon, route
const ITEMS = [
  ['theme', 'New game theme', 'Unlocks the next theme on the Themes page', 'color-palette', '/themes'],
  ['freeze', 'Streak Freeze', 'Protects your squad streak if you miss a day', 'snow', null],
  ['adfree', '1 hour ad-free', 'Turns off banner and full-screen ads', 'eye-off', null],
];

// Display-only card number, always the same for one account. Not a payment card.
function cardDigits(id) {
  let seed = 7;
  let digits = '9';
  const source = String(id || '0');
  for (let i = 0; digits.length < 16; i++) {
    seed = (seed * 31 + source.charCodeAt(i % source.length) + i) % 1000003;
    digits += seed % 10;
  }
  // Mix in the whole id so two accounts rarely share the last digits
  let tail = 0;
  for (const c of source) tail = (tail * 33 + c.charCodeAt(0)) % 10000;
  return digits.slice(0, 12) + String(tail).padStart(4, '0');
}

export default function RewardsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateUser } = useAuth();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(null);
  const [showNumber, setShowNumber] = useState(false);
  const pop = useRef(new Animated.Value(1)).current;

  const apply = (d) => { setData(d); updateUser({ adFreeUntil: d.adFreeUntil }); };
  const fail = (e) => setMessage(e.response?.data?.message || e.message);
  useEffect(() => { if (user?._id) api.get('/rewards').then((r) => apply(r.data)).catch(fail); }, [user?._id]);

  const celebrate = () => {
    pop.setValue(1.5);
    Animated.spring(pop, { toValue: 1, friction: 3, useNativeDriver: true }).start();
  };

  const run = async (key, job) => {
    setBusy(key);
    setMessage('');
    try { await job(); } catch (e) { fail(e); }
    setBusy(null);
  };

  const watch = (type) => run(type, async () => {
    const result = await watchForReward(type, user._id);
    if (!result) return setMessage('Watch the full ad to get the reward');
    apply(result);
    celebrate();
    setMessage(type === 'points' ? '+1 point added to your card' : 'Daily bonus received');
  });

  const redeem = (item) => run(item[0], async () => {
    apply((await api.post('/rewards/redeem', { item: item[0] })).data);
    setDone(item);
  });

  const points = data?.points || 0;
  const used = data?.used?.points || 0;
  const limit = data?.limits?.points || 0;
  const cost = data?.costs?.theme || 5;
  const filled = Math.min(points, cost);
  const mins = Math.ceil(adFreeMsLeft(user) / 60000);
  const canWatch = !!data && used < limit && !busy;
  const bonusReady = data?.bonusTaken && !data?.used?.bonus;
  const close = () => { setOpen(false); setDone(null); setMessage(''); };
  const digits = cardDigits(user?._id);
  const number = (showNumber ? digits : '•'.repeat(12) + digits.slice(-4)).match(/.{4}/g).join('  ');
  // A MongoDB id starts with its creation time in seconds
  const created = new Date(parseInt(String(user?._id || '').slice(0, 8), 16) * 1000);
  const since = Number.isNaN(created.getTime())
    ? '--/--'
    : `${String(created.getMonth() + 1).padStart(2, '0')}/${String(created.getFullYear()).slice(-2)}`;
  const holder = (user?.username || user?.name || 'Player').toUpperCase();

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: insets.top + 8,
        paddingBottom: insets.bottom + 32,
        gap: 18,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.kicker}>MEMBERSHIP</Text>
          <Text style={s.title}>Reward Wallet</Text>
        </View>
        <View style={s.badge}>
          <Ionicons name="diamond" size={14} color={GOLD} />
          <Text style={s.badgeText}>PREMIUM</Text>
        </View>
      </View>

      {!user && <Text style={s.sub}>Log in to get rewards.</Text>}

      {user && (
        <>
          {/* Metal membership card */}
          <View style={s.cardWrap}>
            <LinearGradient
              colors={['#1A1528', '#0C1220', '#0A1F1C', '#12101A']}
              locations={[0, 0.35, 0.7, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={s.card}
            >
              <LinearGradient
                colors={['rgba(232,196,122,0.22)', 'transparent', 'rgba(255,255,255,0.06)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={s.cardGlow} />
              <View style={s.cardArc} />
              <Shine />

              <View style={s.row}>
                <Text style={s.brand}>PROMPT FOUNDRY</Text>
                <View style={s.contactless}>
                  <Ionicons name="wifi" size={18} color={GOLD_SOFT} style={{ transform: [{ rotate: '90deg' }] }} />
                </View>
              </View>

              <View style={s.chipRow}>
                <LinearGradient colors={['#F7E7B8', '#C9A227', '#8B6914', '#E8C47A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.chip}>
                  <View style={s.chipInner} />
                  <View style={s.chipLine} />
                </LinearGradient>
                <View style={s.chipMeta}>
                  <Text style={s.chipLabel}>BALANCE</Text>
                  <Animated.Text style={[s.points, { transform: [{ scale: pop }] }]}>
                    {points}
                    <Text style={s.pts}> PTS</Text>
                  </Animated.Text>
                </View>
              </View>

              <View style={s.row}>
                <Text style={s.number} numberOfLines={1} adjustsFontSizeToFit>{number}</Text>
                <Pressable
                  onPress={() => setShowNumber((v) => !v)}
                  hitSlop={10}
                  style={s.contactless}
                  accessibilityRole="button"
                  accessibilityLabel={showNumber ? 'Hide card number' : 'Show card number'}
                >
                  <Ionicons name={showNumber ? 'eye-off-outline' : 'eye-outline'} size={18} color={GOLD_SOFT} />
                </Pressable>
              </View>

              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={s.fieldLabel}>CARD HOLDER</Text>
                  <Text style={s.holder} numberOfLines={1}>{holder}</Text>
                </View>
                <View>
                  <Text style={s.fieldLabel}>MEMBER SINCE</Text>
                  <Text style={s.holder}>{since}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.fieldLabel}>TIER</Text>
                  <Text style={s.tier}>REWARD</Text>
                </View>
              </View>
            </LinearGradient>
          </View>

          {/* Progress toward theme */}
          <View style={s.panel}>
            <View style={s.panelHead}>
              <View>
                <Text style={s.panelTitle}>
                  {filled < cost ? `${cost - filled} more to unlock a theme` : 'Theme ready to redeem'}
                </Text>
                <Text style={s.sub}>{filled}/{cost} points toward next unlock</Text>
              </View>
              <View style={s.progressPill}>
                <Text style={s.progressPillText}>{Math.round((filled / cost) * 100)}%</Text>
              </View>
            </View>
            <View style={s.track}>
              <View style={[s.trackFill, { width: `${Math.min(100, (filled / cost) * 100)}%` }]} />
            </View>
            <View style={s.stamps}>
              {Array.from({ length: cost }, (_, i) => (
                <View key={i} style={[s.stamp, i < filled && s.stampOn]}>
                  <Ionicons
                    name={i === cost - 1 ? 'gift' : 'star'}
                    size={18}
                    color={i < filled ? '#1A1200' : '#5C6570'}
                  />
                </View>
              ))}
            </View>
          </View>

          {/* Primary CTA */}
          <TouchableOpacity disabled={!canWatch} onPress={() => watch('points')} activeOpacity={0.9} style={!canWatch && s.off}>
            <LinearGradient colors={['#F3D99A', '#E8C47A', '#C9A227']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.cta}>
              <View style={s.ctaIcon}>
                <Ionicons name="play" size={18} color="#1A1200" />
              </View>
              <Text style={s.ctaText}>{busy === 'points' ? 'Loading ad…' : 'Watch video  ·  +1 point'}</Text>
            </LinearGradient>
          </TouchableOpacity>

          <Text style={[s.sub, s.center]}>
            {data ? `Today ${used}/${limit} videos` : 'Loading…'}
            {mins ? `  ·  Ad-free ${mins} min left` : ''}
          </Text>

          <TouchableOpacity style={s.redeem} onPress={() => setOpen(true)} disabled={!data} activeOpacity={0.85}>
            <LinearGradient colors={['rgba(232,196,122,0.12)', 'rgba(232,196,122,0.04)']} style={s.redeemInner}>
              <Ionicons name="gift-outline" size={20} color={GOLD} />
              <Text style={s.redeemText}>Redeem points</Text>
              <Ionicons name="chevron-forward" size={18} color={GOLD} />
            </LinearGradient>
          </TouchableOpacity>

          {bonusReady && (
            <TouchableOpacity style={s.bonus} disabled={!!busy} onPress={() => watch('bonus')} activeOpacity={0.9}>
              <View style={s.bonusIcon}>
                <Ionicons name="sparkles" size={20} color={GOLD} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>Daily bonus</Text>
                <Text style={s.sub}>{busy === 'bonus' ? 'Loading ad…' : '+1 hour ad-free · tap to watch'}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
            </TouchableOpacity>
          )}

          {!!message && <Text style={s.msg}>{message}</Text>}
        </>
      )}

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <Pressable style={s.backdrop} onPress={close} />
        <View style={[s.sheet, { paddingBottom: insets.bottom + 20 }]}>
          <View style={s.sheetHandle} />
          <Text style={s.sheetTitle}>{done ? 'Redeemed' : 'Spend your points'}</Text>
          <Text style={s.sub}>{done ? done[2] : `${points} points available`}</Text>

          {done ? (
            <TouchableOpacity
              style={s.redeem}
              onPress={() => { close(); if (done[4]) router.push(done[4]); }}
            >
              <LinearGradient colors={['rgba(232,196,122,0.16)', 'rgba(232,196,122,0.06)']} style={s.redeemInner}>
                <Text style={s.redeemText}>{done[4] ? 'Choose my theme' : 'Done'}</Text>
              </LinearGradient>
            </TouchableOpacity>
          ) : ITEMS.map((item) => {
            const [id, title, where, icon] = item;
            const price = data?.costs?.[id] || 0;
            const locked = !price || points < price || !!busy;
            return (
              <TouchableOpacity
                key={id}
                style={[s.option, locked && s.off]}
                disabled={locked}
                onPress={() => redeem(item)}
                activeOpacity={0.85}
              >
                <View style={s.optionIcon}>
                  <Ionicons name={icon} size={22} color={GOLD} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{title}</Text>
                  <Text style={s.sub}>{where}</Text>
                </View>
                <View style={s.pricePill}>
                  <Text style={s.price}>{busy === id ? '…' : `${price}`}</Text>
                  <Text style={s.priceUnit}>pt</Text>
                </View>
              </TouchableOpacity>
            );
          })}
          {!!message && !done && <Text style={s.msg}>{message}</Text>}
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create(themed({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#171C21',
    borderWidth: 1,
    borderColor: '#2A3139',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: { color: GOLD, fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  title: { color: '#fff', fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(232,196,122,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(232,196,122,0.28)',
  },
  badgeText: { color: GOLD, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  sub: { color: COLORS.muted, fontSize: 13, lineHeight: 18 },
  center: { textAlign: 'center' },
  msg: { color: GOLD, textAlign: 'center', fontWeight: '700', marginTop: 4 },

  cardWrap: {
    borderRadius: 22,
    shadowColor: '#E8C47A',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  card: {
    borderRadius: 22,
    padding: 22,
    aspectRatio: 1.586,
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(232,196,122,0.22)',
  },
  cardGlow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    right: -70,
    top: -90,
    backgroundColor: 'rgba(232,196,122,0.08)',
  },
  cardArc: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    left: -120,
    bottom: -140,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  brand: { color: GOLD_SOFT, fontWeight: '800', letterSpacing: 2.4, fontSize: 12 },
  contactless: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  chip: {
    width: 48,
    height: 36,
    borderRadius: 8,
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  chipInner: {
    position: 'absolute',
    left: 8,
    top: 8,
    width: 14,
    height: 20,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.2)',
  },
  chipLine: {
    position: 'absolute',
    right: 8,
    top: 10,
    width: 16,
    height: 1,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  chipMeta: { flex: 1 },
  chipLabel: { color: 'rgba(245,230,200,0.55)', fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  points: { color: GOLD_SOFT, fontSize: 36, fontWeight: '900', letterSpacing: -1 },
  pts: { fontSize: 12, letterSpacing: 2, fontWeight: '700', color: GOLD },
  number: {
    flex: 1,
    color: '#F4F1E8',
    fontSize: 19,
    letterSpacing: 1.5,
    fontWeight: '700',
    fontFamily: Platform.select({ ios: 'Courier', default: 'monospace' }),
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 1, height: 1.5 },
    textShadowRadius: 1,
  },
  fieldLabel: { color: 'rgba(245,230,200,0.45)', fontSize: 9, fontWeight: '700', letterSpacing: 1.2, marginBottom: 2 },
  holder: { color: '#fff', fontWeight: '700', fontSize: 14, letterSpacing: 0.8 },
  tier: { color: GOLD, fontSize: 13, fontWeight: '800', letterSpacing: 1.5 },

  panel: {
    backgroundColor: '#14191E',
    borderRadius: 18,
    padding: 16,
    gap: 14,
    borderWidth: 1,
    borderColor: '#252C34',
  },
  panelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  panelTitle: { color: '#fff', fontSize: 15, fontWeight: '700', marginBottom: 2 },
  progressPill: {
    backgroundColor: 'rgba(232,196,122,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  progressPillText: { color: GOLD, fontWeight: '800', fontSize: 12 },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#252C34',
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: GOLD,
  },
  stamps: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  stamp: {
    flex: 1,
    aspectRatio: 1,
    maxWidth: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#2F383F',
    backgroundColor: '#1A1F24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampOn: {
    backgroundColor: GOLD,
    borderColor: GOLD_DEEP,
  },

  cta: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(26,18,0,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { color: '#1A1200', fontSize: 16, fontWeight: '900', letterSpacing: 0.2 },
  off: { opacity: 0.42 },

  redeem: { borderRadius: 16, overflow: 'hidden', borderWidth: 1.5, borderColor: 'rgba(232,196,122,0.45)' },
  redeemInner: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 15,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  redeemText: { color: GOLD, fontSize: 15, fontWeight: '800', flex: 1, textAlign: 'center' },

  bonus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#14191E',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#252C34',
  },
  bonusIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(232,196,122,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { color: '#fff', fontSize: 15, fontWeight: '700' },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)' },
  sheet: {
    backgroundColor: '#0F1317',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    gap: 12,
    borderTopWidth: 1,
    borderColor: '#252C34',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3A424C',
    marginBottom: 4,
  },
  sheetTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#171C21',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#252C34',
  },
  optionIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(232,196,122,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pricePill: {
    backgroundColor: 'rgba(232,196,122,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: 'center',
  },
  price: { color: GOLD, fontWeight: '900', fontSize: 15 },
  priceUnit: { color: GOLD_DEEP, fontSize: 10, fontWeight: '700' },
}));
