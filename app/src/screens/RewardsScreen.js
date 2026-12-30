import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { adFreeMsLeft } from '../utils/adFree';
import { watchForReward } from '../utils/rewardedAds';

const GOLD = '#FFD36B';
const GOLD_DARK = '#C99A2E';

// id, title, short label, description, icon, route
const ITEMS = [
  ['theme', 'New game theme', 'Theme', 'Unlocks the next theme on the Themes page', 'color-palette', '/themes'],
  ['freeze', 'Streak Freeze', 'Freeze', 'Protects your squad streak if you miss a day', 'snow', null],
  ['adfree', '1 hour ad-free', 'Ad-free', 'Turns off banner and full-screen ads', 'eye-off', null],
];

export default function RewardsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateUser } = useAuth();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(null);
  const pop = useRef(new Animated.Value(1)).current;
  const checkScale = useRef(new Animated.Value(0)).current;

  const apply = (d) => {
    setData(d);
    updateUser({ adFreeUntil: d.adFreeUntil });
  };
  const fail = (e) => setMessage(e.response?.data?.message || e.message);

  useEffect(() => {
    if (user?._id) api.get('/rewards').then((r) => apply(r.data)).catch(fail);
  }, [user?._id]);

  const celebrate = () => {
    pop.setValue(1.5);
    Animated.spring(pop, { toValue: 1, friction: 3, useNativeDriver: true }).start();
  };

  const celebrateDone = () => {
    checkScale.setValue(0);
    Animated.spring(checkScale, { toValue: 1, friction: 4, tension: 80, useNativeDriver: true }).start();
  };

  const run = async (key, job) => {
    setBusy(key);
    setMessage('');
    try {
      await job();
    } catch (e) {
      fail(e);
    }
    setBusy(null);
  };

  const watch = (type) =>
    run(type, async () => {
      const result = await watchForReward(type, user._id);
      if (!result) return setMessage('Watch the full ad to get the reward');
      apply(result);
      celebrate();
      setMessage(type === 'points' ? '+1 point added' : 'Daily bonus received');
    });

  const redeem = (item) =>
    run(item[0], async () => {
      apply((await api.post('/rewards/redeem', { item: item[0] })).data);
      setDone(item);
      celebrateDone();
    });

  const points = data?.points || 0;
  const used = data?.used?.points || 0;
  const limit = data?.limits?.points || 0;
  const cost = data?.costs?.theme || 5;
  const filled = Math.min(points, cost);
  const mins = Math.ceil(adFreeMsLeft(user) / 60000);
  const canWatch = !!data && used < limit && !busy;
  const bonusReady = data?.bonusTaken && !data?.used?.bonus;
  const close = () => {
    setOpen(false);
    setDone(null);
    setMessage('');
  };

  const displayName = (user?.username || user?.name || 'Player').toUpperCase();
  const last4 = user?._id ? String(user._id).slice(-4).toUpperCase() : '0000';

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={{
        padding: 16,
        paddingTop: insets.top + 8,
        paddingBottom: insets.bottom + 28,
        gap: 18,
      }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back" style={s.iconBtn}>
          <Ionicons name="menu" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ alignItems: 'center' }}>
          <Text style={s.title}>Reward</Text>
          <Text style={s.subTitle}>My Points & Redemptions</Text>
        </View>
        <TouchableOpacity
          onPress={() => setOpen(true)}
          disabled={!data}
          accessibilityLabel="Redeem"
          style={s.iconBtn}
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {!user && <Text style={[s.sub, s.center]}>Log in to get rewards.</Text>}

      {user && (
        <>
          {/* ICICI / VISA style reward card */}
          <LinearGradient
            colors={['#1C232A', '#14181C', '#0E1114']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={s.visaCard}
          >
            <View style={s.cardShine} />

            {/* Top: bank name + chip + contactless */}
            <View style={s.visaTop}>
              <Text style={s.bankName}>PROMPT FOUNDRY</Text>
              <View style={s.topIcons}>
                <LinearGradient colors={['#FFE9A8', '#C99A2E', '#A67C1A']} style={s.chip}>
                  <View style={s.chipInner} />
                </LinearGradient>
                <Ionicons name="wifi" size={22} color="rgba(255,255,255,0.85)" style={{ transform: [{ rotate: '90deg' }] }} />
              </View>
            </View>

            {/* Card number */}
            <Text style={s.cardNumber}>••••  ••••  ••••  {last4}</Text>

            {/* Valid + name row */}
            <View style={s.validRow}>
              <View>
                <Text style={s.validLabel}>VALID THRU</Text>
                <Text style={s.validValue}>12/29</Text>
              </View>
              <View style={{ flex: 1, paddingLeft: 20 }}>
                <Text style={s.validLabel}>CARD HOLDER</Text>
                <Text style={s.holderName} numberOfLines={1}>{displayName}</Text>
              </View>
              <View style={s.visaBadge}>
                <Text style={s.visaBadgeText}>VISA</Text>
              </View>
            </View>

            {/* Balance strip */}
            <View style={s.balanceStrip}>
              <View>
                <Text style={s.balanceLabel}>Total Balance</Text>
                <Animated.Text style={[s.balanceValue, { transform: [{ scale: pop }] }]}>
                  {points}
                  <Text style={s.balanceUnit}> PTS</Text>
                </Animated.Text>
              </View>
              <TouchableOpacity
                disabled={!canWatch}
                onPress={() => watch('points')}
                style={[s.addBalanceBtn, !canWatch && s.off]}
              >
                <Ionicons name="add" size={16} color="#0E1114" />
                <Text style={s.addBalanceText}>
                  {busy === 'points' ? 'Loading…' : 'Add Points'}
                </Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>

          {/* Progress toward theme */}
          <View style={s.progressPanel}>
            <Text style={s.progressTitle}>
              {filled < cost
                ? `${cost - filled} more points to unlock a theme`
                : 'Theme ready to redeem'}
            </Text>
            <View style={s.stamps}>
              {Array.from({ length: cost }, (_, i) => (
                <View key={i} style={[s.stamp, i < filled && s.stampOn]}>
                  <Ionicons
                    name={i === cost - 1 ? 'gift' : 'star'}
                    size={18}
                    color={i < filled ? '#3A2600' : '#667085'}
                  />
                </View>
              ))}
            </View>
          </View>

          {/* Quick Redeem */}
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Quick Redeem</Text>
            <TouchableOpacity onPress={() => setOpen(true)}>
              <Text style={s.seeMore}>See more</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.redeemRow}
          >
            {ITEMS.map((item) => {
              const [id, , short, , icon] = item;
              const price = data?.costs?.[id] || 0;
              const locked = !price || points < price || !!busy;
              return (
                <TouchableOpacity
                  key={id}
                  style={[s.redeemChip, locked && s.off]}
                  disabled={locked}
                  onPress={() => setOpen(true)}
                >
                  <View style={[s.avatarCircle, locked && { borderColor: COLORS.border }]}>
                    <Ionicons name={icon} size={26} color={locked ? COLORS.muted : GOLD} />
                  </View>
                  <Text style={s.redeemChipName}>{short}</Text>
                  <Text style={s.redeemChipPrice}>{price} pt</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Earn with Videos */}
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Earn with Videos</Text>
            <Text style={s.seeMore}>
              {data ? `${used}/${limit} today` : '…'}
            </Text>
          </View>

          <View style={s.txnList}>
            <TouchableOpacity
              style={[s.txnCard, !canWatch && s.off]}
              disabled={!canWatch}
              onPress={() => watch('points')}
            >
              <View style={[s.txnAvatar, { backgroundColor: '#1C232A' }]}>
                <Ionicons name="play-circle" size={28} color={GOLD} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.txnName}>Watch video</Text>
                <Text style={s.txnDate}>
                  {busy === 'points' ? 'Loading ad…' : 'Earn +1 point'}
                </Text>
              </View>
              <Text style={[s.txnAmount, { color: COLORS.success }]}>+1 PTS</Text>
            </TouchableOpacity>

            {bonusReady && (
              <TouchableOpacity
                style={[s.txnCard, !!busy && s.off]}
                disabled={!!busy}
                onPress={() => watch('bonus')}
              >
                <View style={[s.txnAvatar, { backgroundColor: '#1C232A' }]}>
                  <Ionicons name="sunny" size={26} color={GOLD} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.txnName}>Daily bonus</Text>
                  <Text style={s.txnDate}>
                    {busy === 'bonus' ? 'Loading ad…' : '+1 hour ad-free'}
                  </Text>
                </View>
                <Text style={[s.txnAmount, { color: COLORS.success }]}>+1h</Text>
              </TouchableOpacity>
            )}

            {mins > 0 && (
              <View style={s.txnCard}>
                <View style={[s.txnAvatar, { backgroundColor: '#1C232A' }]}>
                  <Ionicons name="eye-off" size={24} color={COLORS.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.txnName}>Ad-free active</Text>
                  <Text style={s.txnDate}>{mins} min remaining</Text>
                </View>
                <Text style={[s.txnAmount, { color: COLORS.success }]}>ON</Text>
              </View>
            )}
          </View>

          {!!message && <Text style={s.msg}>{message}</Text>}
        </>
      )}

      {/* Redeem sheet + payment-style success */}
      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <Pressable style={s.backdrop} onPress={close} />
        <View style={[s.sheet, { paddingBottom: insets.bottom + 20 }]}>
          {done ? (
            <View style={s.successWrap}>
              <Animated.View style={[s.checkCircle, { transform: [{ scale: checkScale }] }]}>
                <Ionicons name="checkmark" size={42} color="#0E1114" />
              </Animated.View>
              <Text style={s.successTitle}>Redeemed successfully</Text>
              <Text style={s.successItem}>{done[1]}</Text>
              <Text style={s.sub}>{done[3]}</Text>
              <Text style={[s.sub, { marginTop: 8 }]}>
                Remaining balance · {points} PTS
              </Text>
              <TouchableOpacity
                style={s.successCta}
                onPress={() => {
                  close();
                  if (done[5]) router.push(done[5]);
                }}
              >
                <Text style={s.successCtaText}>
                  {done[5] ? 'Choose my theme' : 'Done'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={s.sheetTitle}>Redeem points</Text>
              <Text style={s.sub}>Available · {points} PTS</Text>
              {ITEMS.map((item) => {
                const [id, title, , where, icon] = item;
                const price = data?.costs?.[id] || 0;
                const locked = !price || points < price || !!busy;
                return (
                  <TouchableOpacity
                    key={id}
                    style={[s.option, locked && s.off]}
                    disabled={locked}
                    onPress={() => redeem(item)}
                  >
                    <View style={s.optionIcon}>
                      <Ionicons name={icon} size={22} color={GOLD} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.name}>{title}</Text>
                      <Text style={s.sub}>{where}</Text>
                    </View>
                    <Text style={s.price}>
                      {busy === id ? '…' : `${price} pt`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {!!message && !done && <Text style={s.msg}>{message}</Text>}
            </>
          )}
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#fff', fontSize: 20, fontWeight: '800' },
  subTitle: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  sub: { color: COLORS.muted, fontSize: 13 },
  center: { textAlign: 'center' },
  msg: { color: GOLD, textAlign: 'center', fontWeight: '700', marginTop: 4 },

  // ICICI / VISA style card
  visaCard: {
    borderRadius: 18,
    padding: 20,
    paddingBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 211, 107, 0.22)',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    aspectRatio: 1.586,
    justifyContent: 'space-between',
  },
  cardShine: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    right: -90,
    top: -100,
    backgroundColor: 'rgba(255, 211, 107, 0.07)',
  },
  visaTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bankName: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  topIcons: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chip: {
    width: 44,
    height: 32,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipInner: {
    width: 28,
    height: 20,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.25)',
  },
  cardNumber: {
    color: '#E8ECF0',
    fontSize: 18,
    letterSpacing: 3.5,
    fontWeight: '600',
    marginTop: 8,
  },
  validRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 4,
  },
  validLabel: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  validValue: { color: '#fff', fontSize: 13, fontWeight: '700' },
  holderName: { color: '#fff', fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
  visaBadge: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  visaBadgeText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 1,
  },
  balanceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  balanceLabel: { color: COLORS.muted, fontSize: 11, marginBottom: 2 },
  balanceValue: { color: GOLD, fontSize: 26, fontWeight: '900' },
  balanceUnit: { fontSize: 12, letterSpacing: 1, fontWeight: '700' },
  addBalanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GOLD,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
  },
  addBalanceText: { color: '#0E1114', fontSize: 13, fontWeight: '800' },

  // Progress
  progressPanel: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  progressTitle: { color: '#fff', fontSize: 14, fontWeight: '700' },
  stamps: { flexDirection: 'row', justifyContent: 'space-between' },
  stamp: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: '#344054',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampOn: { backgroundColor: GOLD, borderColor: GOLD_DARK },

  // Sections
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  seeMore: { color: COLORS.muted, fontSize: 13 },

  // Quick Redeem chips
  redeemRow: { gap: 14, paddingVertical: 4 },
  redeemChip: { alignItems: 'center', width: 76 },
  avatarCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.card,
    borderWidth: 2,
    borderColor: 'rgba(255, 211, 107, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  redeemChipName: { color: '#fff', fontSize: 13, fontWeight: '600' },
  redeemChipPrice: { color: GOLD, fontSize: 11, fontWeight: '700', marginTop: 2 },

  // Video / txn list
  txnList: { gap: 10 },
  txnCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  txnAvatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txnName: { color: '#fff', fontSize: 15, fontWeight: '700' },
  txnDate: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  txnAmount: { fontSize: 14, fontWeight: '800' },

  off: { opacity: 0.4 },

  // Modal
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: {
    backgroundColor: '#11161B',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    gap: 12,
  },
  sheetTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1C232A',
    borderRadius: 16,
    padding: 14,
  },
  optionIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 211, 107, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { color: '#fff', fontSize: 15, fontWeight: '700' },
  price: { color: GOLD, fontWeight: '900', fontSize: 15 },

  // Payment success
  successWrap: { alignItems: 'center', paddingVertical: 12, gap: 8 },
  checkCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: GOLD,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  successTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  successItem: { color: GOLD, fontSize: 16, fontWeight: '700' },
  successCta: {
    marginTop: 16,
    backgroundColor: GOLD,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
  },
  successCtaText: { color: '#0E1114', fontSize: 16, fontWeight: '900' },
});
