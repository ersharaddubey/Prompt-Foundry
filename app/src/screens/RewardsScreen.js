import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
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
// id, title, where it is used, icon, route
const ITEMS = [
  ['theme', 'New game theme', 'Unlocks the next theme on the Themes page', 'color-palette', '/themes'],
  ['freeze', 'Streak Freeze', 'Protects your squad streak if you miss a day', 'snow', null],
  ['adfree', '1 hour ad-free', 'Turns off banner and full-screen ads', 'eye-off', null],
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

  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, gap: 14 }}>
      <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={24} color="#fff" />
      </TouchableOpacity>
      <Text style={s.title}>My Rewards</Text>
      {!user && <Text style={s.sub}>Log in to get rewards.</Text>}
      {user && (
        <>
          <LinearGradient colors={['#3B1D6E', '#1E3A8A', '#0F766E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.card}>
            <View style={s.shine} />
            <View style={s.row}>
              <Text style={s.brand}>PROMPT FOUNDRY</Text>
              <Ionicons name="wifi" size={20} color="#fff" style={{ transform: [{ rotate: '90deg' }] }} />
            </View>
            <LinearGradient colors={['#FFE9A8', '#C99A2E']} style={s.chip} />
            <Animated.Text style={[s.points, { transform: [{ scale: pop }] }]}>{points} <Text style={s.pts}>POINTS</Text></Animated.Text>
            <Text style={s.number}>••••  ••••  ••••  {String(user._id).slice(-4).toUpperCase()}</Text>
            <View style={s.row}>
              <Text style={s.holder} numberOfLines={1}>{(user.username || user.name || 'Player').toUpperCase()}</Text>
              <Text style={s.tier}>REWARD CARD</Text>
            </View>
          </LinearGradient>

          <View style={s.panel}>
            <Text style={s.name}>{filled < cost ? `${cost - filled} more to unlock a theme` : 'Your theme is ready to redeem!'}</Text>
            <View style={s.stamps}>
              {Array.from({ length: cost }, (_, i) => (
                <View key={i} style={[s.stamp, i < filled && s.stampOn]}>
                  <Ionicons name={i === cost - 1 ? 'gift' : 'star'} size={20} color={i < filled ? '#3A2600' : '#667085'} />
                </View>
              ))}
            </View>
          </View>

          <TouchableOpacity disabled={!canWatch} onPress={() => watch('points')} style={!canWatch && s.off}>
            <LinearGradient colors={['#FFE08A', '#F59E0B']} style={s.cta}>
              <Ionicons name="play-circle" size={24} color="#3A2600" />
              <Text style={s.ctaText}>{busy === 'points' ? 'Loading ad…' : 'Watch video  +1 point'}</Text>
            </LinearGradient>
          </TouchableOpacity>
          <Text style={[s.sub, s.center]}>{data ? `Today ${used}/${limit} videos` : 'Loading…'}{mins ? ` · Ad-free ${mins} min left` : ''}</Text>

          <TouchableOpacity style={s.redeem} onPress={() => setOpen(true)} disabled={!data}>
            <Ionicons name="gift" size={20} color={GOLD} />
            <Text style={s.redeemText}>Redeem points</Text>
          </TouchableOpacity>

          {bonusReady && (
            <TouchableOpacity style={s.panel} disabled={!!busy} onPress={() => watch('bonus')}>
              <Text style={s.name}>Daily bonus: +1 hour ad-free</Text>
              <Text style={s.sub}>{busy === 'bonus' ? 'Loading ad…' : 'Tap to watch an ad'}</Text>
            </TouchableOpacity>
          )}
          {!!message && <Text style={s.msg}>{message}</Text>}
        </>
      )}

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <Pressable style={s.backdrop} onPress={close} />
        <View style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={s.name}>{done ? '🎉 Redeemed!' : `Use your points · ${points} available`}</Text>
          {done ? (
            <>
              <Text style={s.sub}>{done[2]}</Text>
              <TouchableOpacity style={s.redeem} onPress={() => { close(); if (done[4]) router.push(done[4]); }}>
                <Text style={s.redeemText}>{done[4] ? 'Choose my theme' : 'Done'}</Text>
              </TouchableOpacity>
            </>
          ) : ITEMS.map((item) => {
            const [id, title, where, icon] = item;
            const price = data?.costs?.[id] || 0;
            const locked = !price || points < price || !!busy;
            return (
              <TouchableOpacity key={id} style={[s.option, locked && s.off]} disabled={locked} onPress={() => redeem(item)}>
                <Ionicons name={icon} size={24} color={GOLD} />
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{title}</Text>
                  <Text style={s.sub}>{where}</Text>
                </View>
                <Text style={s.price}>{busy === id ? '…' : `${price} pt`}</Text>
              </TouchableOpacity>
            );
          })}
          {!!message && !done && <Text style={s.msg}>{message}</Text>}
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  title: { color: '#fff', fontSize: 26, fontWeight: '800' },
  sub: { color: COLORS.muted, fontSize: 13 },
  center: { textAlign: 'center' },
  msg: { color: GOLD, textAlign: 'center', fontWeight: '700' },
  card: { borderRadius: 20, padding: 20, aspectRatio: 1.586, justifyContent: 'space-between', overflow: 'hidden', elevation: 8 },
  shine: { position: 'absolute', width: 260, height: 260, borderRadius: 130, right: -80, top: -120, backgroundColor: 'rgba(255,255,255,0.10)' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  brand: { color: '#fff', fontWeight: '800', letterSpacing: 2 },
  chip: { width: 42, height: 30, borderRadius: 6 },
  points: { color: GOLD, fontSize: 34, fontWeight: '900', alignSelf: 'flex-start' },
  pts: { fontSize: 13, letterSpacing: 2 },
  number: { color: '#E5E7EB', fontSize: 16, letterSpacing: 2 },
  holder: { color: '#fff', fontWeight: '700', flex: 1 },
  tier: { color: GOLD, fontSize: 11, fontWeight: '800' },
  panel: { backgroundColor: '#171C21', borderRadius: 16, padding: 14, gap: 10 },
  name: { color: '#fff', fontSize: 16, fontWeight: '700' },
  stamps: { flexDirection: 'row', justifyContent: 'space-between' },
  stamp: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: '#344054', alignItems: 'center', justifyContent: 'center' },
  stampOn: { backgroundColor: GOLD, borderColor: '#F59E0B' },
  cta: { flexDirection: 'row', gap: 8, borderRadius: 14, paddingVertical: 15, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#3A2600', fontSize: 16, fontWeight: '900' },
  off: { opacity: 0.4 },
  redeem: { flexDirection: 'row', gap: 8, borderWidth: 2, borderColor: GOLD, borderRadius: 14, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  redeemText: { color: GOLD, fontSize: 16, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { backgroundColor: '#11161B', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, gap: 12 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#1C232A', borderRadius: 14, padding: 14 },
  price: { color: GOLD, fontWeight: '900' },
});
