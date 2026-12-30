import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdEventType, RewardedAd, RewardedAdEventType, TestIds } from 'react-native-google-mobile-ads';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { loadConfig, startAdMob } from '../components/AdBanner';
import { AD_UNITS } from '../constants/adUnits';
import { COLORS } from '../constants/config';
import { adFreeMsLeft } from '../utils/adFree';

const REWARDS = [
  ['adfree', '1 ghanta ad-free', 'Banner aur full-screen ads band'],
  ['freeze', '1 Streak Freeze', 'Ek din miss ho to streak bache'],
  ['bonus', 'Daily bonus + 1 ghanta', 'Blue Tick daily bonus ke baad'],
];

// true = user ne ad poora dekha.
async function watchAd() {
  const config = await loadConfig();
  if (!(await startAdMob())) throw new Error('Ad abhi available nahi hai');
  const ad = RewardedAd.createForAdRequest(__DEV__ || config.admobTest !== false ? TestIds.REWARDED : AD_UNITS.rewarded);
  return new Promise((resolve, reject) => {
    let earned = false;
    ad.addAdEventListener(RewardedAdEventType.LOADED, () => ad.show().catch(reject));
    ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => { earned = true; });
    ad.addAdEventListener(AdEventType.CLOSED, () => resolve(earned));
    ad.addAdEventListener(AdEventType.ERROR, () => reject(new Error('Ad load nahi hua, thodi der baad try karo')));
    ad.load();
  });
}

export default function RewardsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateUser } = useAuth();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState('');

  const apply = (d) => { setData(d); updateUser({ adFreeUntil: d.adFreeUntil }); };
  const fail = (e) => setMessage(e.response?.data?.message || e.message);
  const load = () => api.get('/rewards').then((r) => apply(r.data)).catch(fail);
  useEffect(() => { if (user?._id) load(); }, [user?._id]);

  const claim = async (type) => {
    setBusy(type);
    setMessage('');
    try {
      if (await watchAd()) {
        apply((await api.post('/rewards/claim', { type })).data);
        setMessage('Reward mil gaya!');
      } else setMessage('Poora ad dekhne par hi reward milega');
    } catch (e) { fail(e); }
    setBusy(null);
  };

  const mins = Math.ceil(adFreeMsLeft(user) / 60000);

  return (
    <ScrollView style={s.screen} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, gap: 12 }}>
      <TouchableOpacity onPress={() => router.back()}><Text style={s.back}>‹ Back</Text></TouchableOpacity>
      <Text style={s.title}>Rewards</Text>
      <Text style={s.sub}>{mins ? `Ad-free: ${Math.floor(mins / 60)}h ${mins % 60}m baaki` : 'Ad dekho, reward pao'}</Text>
      {!!message && <Text style={s.msg}>{message}</Text>}
      {!user && <Text style={s.sub}>Rewards ke liye login karo.</Text>}
      {user && REWARDS.map(([type, name, info]) => {
        const used = data?.used?.[type] || 0;
        const limit = data?.limits?.[type] || 0;
        const locked = !data || used >= limit || (type === 'bonus' && !data.bonusTaken);
        return (
          <View key={type} style={s.card}>
            <Text style={s.name}>{name}</Text>
            <Text style={s.sub}>{info}{data ? ` · Aaj ${used}/${limit}` : ''}</Text>
            <TouchableOpacity style={[s.button, (locked || busy) && { opacity: 0.4 }]} disabled={locked || !!busy} onPress={() => claim(type)}>
              <Text style={s.buttonText}>{busy === type ? 'Ad load ho raha hai…' : 'Ad dekho'}</Text>
            </TouchableOpacity>
          </View>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  back: { color: COLORS.primary, fontSize: 16 },
  title: { color: '#fff', fontSize: 24, fontWeight: '800' },
  sub: { color: COLORS.muted },
  msg: { color: COLORS.primary },
  card: { backgroundColor: '#171C21', borderRadius: 14, padding: 14, gap: 8 },
  name: { color: '#fff', fontSize: 16, fontWeight: '700' },
  button: { backgroundColor: COLORS.primary, borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  buttonText: { color: '#0E1114', fontWeight: '700' },
});
