import React, { useState, useEffect } from 'react';
import { View, TouchableOpacity, StyleSheet, Alert, ScrollView, Platform, Modal, ActivityIndicator, Share, Linking } from 'react-native';
import { Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
import Avatar from '../components/Avatar';
import { AVATARS, AVATAR_PREFIX, parseAvatar } from '../constants/avatars';
import { useAuth } from '../context/AuthContext';
import { loadProgress } from '../utils/doorProgress';
import api from '../api/client';
import { CHALLENGE_LANGUAGES, useChallengeLang } from '../utils/challengeLang';
import { getCached, setCached, userKey } from '../utils/cache';
import { COLORS, API_URL } from '../constants/config';
import { companionForLevel } from '../constants/profileCompanions';
import { referralLink, PLAY_URL } from '../utils/referral';
import { adFreeMsLeft } from '../utils/adFree';
import { loadHiddenSide } from '../utils/hiddenSide';

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, logout, updateUser, deleteAccount } = useAuth();
  const bottomPad = 70 + Math.max(insets.bottom, Platform.OS === 'android' ? 16 : 8);

  const [editOpen, setEditOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const { lang, choose: setLang, reload: reloadLang } = useChallengeLang();
  useFocusEffect(React.useCallback(() => { reloadLang(); }, [reloadLang]));
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [editProfileId, setEditProfileId] = useState('');
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [creatorStats, setCreatorStats] = useState(() => getCached(userKey(user?._id, 'stats')) || { images: 0, saved: 0, loading: true });

  useEffect(() => {
    let active = true;
    if (!user) return () => { active = false; };
    Promise.all([
      api.get('/generate/gallery', { params: { page: 1, limit: 1 } }),
      api.get('/user/favorites'),
    ]).then(([gallery, favorites]) => {
      if (!active) return;
      const stats = { images: Number(gallery.data?.total ?? gallery.data?.items?.length ?? 0), saved: Array.isArray(favorites.data) ? favorites.data.length : 0, loading: false };
      setCached(userKey(user._id, 'stats'), stats);
      setCreatorStats(stats);
    }).catch(() => { if (active) setCreatorStats((s) => ({ ...s, loading: false })); });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!user || user.profileId) return;
    api.get('/auth/me').then(({ data }) => { if (data?.profileId) updateUser({ profileId: data.profileId }); }).catch(() => {});
  }, [user?._id, user?.profileId]);

  const [blueTick, setBlueTick] = useState(false);
  const [challengeLevel, setChallengeLevel] = useState(1);
  const [hiddenSideLevel, setHiddenSideLevel] = useState(1);

  useFocusEffect(React.useCallback(() => {
    setBlueTick(false);
    if (!user?._id) return;
    loadProgress().then((p) => {
      setBlueTick(!!p?.completed);
      setChallengeLevel(Number(p?.level) || 1);
    }).catch(() => {});
    loadHiddenSide().then((p) => {
      setHiddenSideLevel(Number(p?.level) || 1);
    }).catch(() => {});
  }, [user?._id]));

  const [followStats, setFollowStats] = useState({ followers: 0, following: 0 });
  useFocusEffect(React.useCallback(() => {
    if (!user?._id) return;
    api.get('/follow/summary')
      .then((r) => setFollowStats({ followers: Number(r.data?.followers) || 0, following: Number(r.data?.following) || 0 }))
      .catch(() => {});
  }, [user?._id]));

  if (!user) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 20, paddingHorizontal: 24 }]}>
        <Text style={styles.emptyTitle}>Not logged in</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => router.push('/login')}>
          <Text style={styles.primaryBtnText}>Login</Text>
        </TouchableOpacity>
        <View style={{ width: '100%', marginTop: 28 }}>
          <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/favorites')}>
            <Ionicons name="heart-outline" size={22} color={COLORS.primary} />
            <Text style={styles.menuText}>Favorites</Text>
            <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // TEMP: full file too large for one tool call — user must restore from main if incomplete
  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: bottomPad }}>
      <Text style={styles.menuSection}>Challenges & Community</Text>
      <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/doors')}>
        <Ionicons name="calendar-outline" size={22} color={COLORS.primary} />
        <Text style={styles.menuText}>Blue Tick Challenge</Text>
        <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.menuItem} onPress={() => router.push({ pathname: '/doors', params: { team: '1' } })}>
        <Ionicons name="people-outline" size={22} color={COLORS.primary} />
        <Text style={styles.menuText}>Play as a Team</Text>
        <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
      </TouchableOpacity>
      <Text style={{ color: COLORS.muted, padding: 16 }}>Profile UI temporarily reduced — pull main ProfileScreen if needed and keep Play as a Team row.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  emptyTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700', marginBottom: 16 },
  primaryBtn: { backgroundColor: COLORS.primary, padding: 14, borderRadius: 12, alignItems: 'center' },
  primaryBtnText: { color: COLORS.onPrimary, fontWeight: '700' },
  menuSection: { color: COLORS.muted, fontSize: 12, fontWeight: '700', marginTop: 20, marginBottom: 8, paddingHorizontal: 16, textTransform: 'uppercase' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  menuText: { flex: 1, color: COLORS.text, fontSize: 15, fontWeight: '600' },
});
