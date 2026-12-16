import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
  Platform,
  Modal,
  TextInput,
  ActivityIndicator,
  Share,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
import Avatar from '../components/Avatar';
import { AVATARS, AVATAR_PREFIX, parseAvatar } from '../constants/avatars';
import { useAuth } from '../context/AuthContext';
import { loadProgress } from '../utils/doorProgress';
import api from '../api/client';
import { COLORS, API_URL } from '../constants/config';

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, logout, updateUser, deleteAccount } = useAuth();
  const bottomPad = 70 + Math.max(insets.bottom, Platform.OS === 'android' ? 16 : 8);

  const [editOpen, setEditOpen] = useState(false);
  const [editProfileId, setEditProfileId] = useState('');
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [creatorStats, setCreatorStats] = useState({ images: 0, saved: 0, loading: true });

  useEffect(() => {
    let active = true;
    if (!user) return () => { active = false; };
    Promise.all([
      api.get('/generate/gallery', { params: { page: 1, limit: 1 } }),
      api.get('/user/favorites'),
    ]).then(([gallery, favorites]) => {
      if (!active) return;
      setCreatorStats({ images: Number(gallery.data?.total ?? gallery.data?.items?.length ?? 0), saved: Array.isArray(favorites.data) ? favorites.data.length : 0, loading: false });
    }).catch(() => { if (active) setCreatorStats((s) => ({ ...s, loading: false })); });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!user || user.profileId) return;
    api.get('/auth/me').then(({ data }) => { if (data?.profileId) updateUser({ profileId: data.profileId }); }).catch(() => {});
  }, [user?._id, user?.profileId]);

  const [blueTick, setBlueTick] = useState(false);
  const [challengeLevel, setChallengeLevel] = useState(1);
  const [trendingToday, setTrendingToday] = useState([]);
  const [trendingLoading, setTrendingLoading] = useState(false);

  useFocusEffect(React.useCallback(() => {
    setBlueTick(false);
    if (!user?._id) return;
    loadProgress().then((p) => {
      setBlueTick(!!p?.completed);
      setChallengeLevel(Number(p?.level) || 1);
    }).catch(() => {});
  }, [user?._id]));

  // Trending of the Day — top genuine-engagement posts from the last 24h
  useFocusEffect(React.useCallback(() => {
    let active = true;
    setTrendingLoading(true);
    api.get('/community/feed', { params: { section: 'today', page: 1, limit: 8 } })
      .then(({ data }) => {
        if (!active) return;
        setTrendingToday(Array.isArray(data?.items) ? data.items : []);
      })
      .catch(() => { if (active) setTrendingToday([]); })
      .finally(() => { if (active) setTrendingLoading(false); });
    return () => { active = false; };
  }, [user?._id]));

  // Followers / Following counts, refreshed every time the Profile tab is focused.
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
          <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/travel')}>
            <Ionicons name="airplane-outline" size={22} color={COLORS.primary} />
            <Text style={styles.menuText}>Travel</Text>
            <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const inviteFriends = () => {
    const link = `${API_URL}/invite/${user.profileId || 'app'}`;
    Share.share({ message: `Prompt Foundry:🎨 ${link}` });
  };

  const openEdit = () => {
    setEditName(user.name || '');
    setEditProfileId(user.profileId || '');
    setEditOpen(true);
  };

  const chooseAvatar = async (id) => {
    setUploadingAvatar(true);
    try {
      const { data } = await api.patch('/auth/profile', { avatar: AVATAR_PREFIX + id });
      await updateUser({ avatar: data.avatar });
      setAvatarOpen(false);
    } catch (e) {
      Alert.alert('Could not change avatar', e.response?.data?.message || e.message);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const saveProfile = async () => {
    const name = editName.trim();
    if (name.length < 2) {
      Alert.alert('Invalid name', 'Name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.patch('/auth/profile', { name, profileId: editProfileId });
      await updateUser({
        name: data.name,
        profileId: data.profileId,
        avatar: data.avatar,
        email: data.email,
        credits: data.credits,
        dailyCredits: data.dailyCredits,
      });
      setEditOpen(false);
      Alert.alert('Saved', 'Profile updated.');
    } catch (e) {
      Alert.alert('Error', e.response?.data?.message || e.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Kya aap logout karna chahte ho?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/(tabs)');
        },
      },
    ]);
  };

  const handleDeleteProfile = () => {
    Alert.alert(
      'Delete Profile',
      'Are you sure? Account permanently delete ho jayega.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAccount();
              router.replace('/(tabs)');
            } catch (e) {
              Alert.alert('Error', e.response?.data?.message || e.message || 'Could not delete account');
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>Profile</Text>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}>
        <View style={styles.heroCard}>
          <LinearGradient colors={['#3A424B', '#14181C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cover}>
            <View style={styles.coverCircleA} />
            <View style={styles.coverCircleB} />
          </LinearGradient>

          <View style={styles.heroBody}>
            <TouchableOpacity
              style={styles.avatarRing}
              onPress={() => setAvatarOpen(true)}
              disabled={uploadingAvatar}
              activeOpacity={0.85}
              accessibilityLabel="Change avatar"
            >
              <Avatar avatar={user.avatar} name={user.name} size={92} />
              <View style={styles.avatarBadge}>
                <Ionicons name="happy-outline" size={15} color={COLORS.onPrimary} />
              </View>
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <Text style={[styles.name, { flexShrink: 1 }]} numberOfLines={1}>{user.name || 'User'}</Text>
              {blueTick && <Ionicons name="checkmark-circle" size={20} color="#1D9BF0" accessibilityLabel="Blue tick" />}
            </View>
            {challengeLevel > 1 && (
              <Text style={styles.levelHint}>Blue Tick Challenge {challengeLevel}</Text>
            )}
            {!!user.profileId && (
              <View style={styles.handlePill}>
                <Text style={styles.handleText}>@{user.profileId}</Text>
              </View>
            )}
            <Text style={styles.email} numberOfLines={1}>{user.email}</Text>

            <View style={styles.statStrip}>
              <TouchableOpacity style={styles.statItem} onPress={() => router.push('/gallery')} activeOpacity={0.7}>
                <Text style={styles.statNum}>{creatorStats.loading ? '—' : creatorStats.images}</Text>
                <Text style={styles.statCaption}>Images</Text>
              </TouchableOpacity>
              <View style={styles.statDivider} />
              <TouchableOpacity style={styles.statItem} onPress={() => router.push('/follow?tab=followers')} activeOpacity={0.7}>
                <Text style={styles.statNum}>{followStats.followers}</Text>
                <Text style={styles.statCaption}>Followers</Text>
              </TouchableOpacity>
              <View style={styles.statDivider} />
              <TouchableOpacity style={styles.statItem} onPress={() => router.push('/follow?tab=following')} activeOpacity={0.7}>
                <Text style={styles.statNum}>{followStats.following}</Text>
                <Text style={styles.statCaption}>Following</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.editBtn} onPress={openEdit} activeOpacity={0.85}>
                <Ionicons name="create-outline" size={18} color={COLORS.onPrimary} />
                <Text style={styles.editBtnText}>Edit Profile</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.iconBtn} onPress={() => router.push('/follow?tab=find')} accessibilityLabel="Find people">
                <Ionicons name="person-add-outline" size={20} color={COLORS.text} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.iconBtn} onPress={inviteFriends} accessibilityLabel="Share profile">
                <Ionicons name="share-social-outline" size={20} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.statsRow}>
          <TouchableOpacity style={[styles.statCard, { flex: 1 }]} onPress={() => router.push('/gallery')} activeOpacity={0.8}>
            <Ionicons name="images-outline" size={22} color={COLORS.primary} />
            <Text style={styles.tileTitle}>My Gallery</Text>
            <Text style={styles.statLabel}>Open Gallery</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.statCard, { flex: 1 }]} onPress={() => router.push('/favorites')} activeOpacity={0.8}>
            <Ionicons name="heart-outline" size={22} color={COLORS.primary} />
            <Text style={styles.tileTitle}>Saved · {creatorStats.loading ? '—' : creatorStats.saved}</Text>
            <Text style={styles.statLabel}>Open Favorites</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.trendBlock}>
          <View style={styles.trendHead}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="trophy" size={18} color={COLORS.primary} />
              <Text style={styles.trendTitle}>Trending of the Day</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/community')} hitSlop={8}>
              <Text style={styles.trendSeeAll}>See all</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.trendBlurb}>Highest genuine engagement in the last 24 hours (likes, comments, remixes, saves).</Text>
          {trendingLoading ? (
            <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} />
          ) : trendingToday.length === 0 ? (
            <Text style={styles.trendEmpty}>No posts trending today yet. Share a creation in Community.</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trendRow}>
              {trendingToday.map((item, index) => (
                <TouchableOpacity
                  key={String(item._id)}
                  style={styles.trendCard}
                  activeOpacity={0.85}
                  onPress={() => router.push('/community')}
                >
                  <Image source={{ uri: item.imageUrl }} style={styles.trendImg} />
                  <View style={styles.trendRank}>
                    <Text style={styles.trendRankText}>#{index + 1}</Text>
                  </View>
                  <Text style={styles.trendMeta} numberOfLines={1}>
                    {(item.likeCount ?? item.likes?.length ?? 0)} likes · {item.creator?.name || 'Creator'}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/doors')}>
          <Ionicons name="calendar-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Blue Tick Challenge</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/community')}>
          <Ionicons name="people-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Creator Community</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/image-editor')}>
          <Ionicons name="color-wand-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Image Editor</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/generation-history')}>
          <Ionicons name="time-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Generation History</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/profile-tools?section=recent')}>
          <Ionicons name="time-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Recently Viewed</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/profile-tools?section=settings')}>
          <Ionicons name="notifications-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Notifications & Preferences</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/travel')}>
          <Ionicons name="airplane-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Travel</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={inviteFriends}>
          <Ionicons name="people-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Invite Friends</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/help')}>
          <Ionicons name="help-circle-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Help & Support</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={COLORS.danger} />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.deleteBtn, deleting && { opacity: 0.6 }]}
          onPress={handleDeleteProfile}
          disabled={deleting}
        >
          {deleting ? (
            <ActivityIndicator color={COLORS.danger} />
          ) : (
            <>
              <Ionicons name="trash-outline" size={20} color={COLORS.danger} />
              <Text style={styles.deleteText}>Delete Profile</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={avatarOpen} animationType="slide" transparent onRequestClose={() => setAvatarOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choose your avatar</Text>
              <TouchableOpacity onPress={() => setAvatarOpen(false)}><Ionicons name="close" size={24} color={COLORS.muted} /></TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, paddingVertical: 8 }}>
              {AVATARS.map((a) => {
                const on = parseAvatar(user.avatar)?.id === a.id;
                return (
                  <TouchableOpacity key={a.id} disabled={uploadingAvatar} onPress={() => chooseAvatar(a.id)} style={{ borderRadius: 34, borderWidth: 3, borderColor: on ? COLORS.primary : 'transparent', padding: 2, opacity: uploadingAvatar ? 0.6 : 1 }}>
                    <Avatar avatar={AVATAR_PREFIX + a.id} size={56} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={editOpen} animationType="slide" transparent onRequestClose={() => setEditOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setEditOpen(false)}>
                <Ionicons name="close" size={24} color={COLORS.muted} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={styles.modalAvatarWrap}
              onPress={() => { setEditOpen(false); setAvatarOpen(true); }}
              disabled={uploadingAvatar}
            >
              <Avatar avatar={user.avatar} name={editName || user.name} size={72} />
              <Text style={styles.changePhotoText}>Choose cartoon avatar</Text>
            </TouchableOpacity>
            <Text style={styles.inputLabel}>Profile ID</Text>
            <TextInput
              style={styles.input}
              value={editProfileId}
              onChangeText={(v) => setEditProfileId(v.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
              placeholder="your_id (3-24: letters, numbers, _ .)"
              placeholderTextColor={COLORS.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={24}
            />
            <Text style={styles.inputLabel}>Name</Text>
            <TextInput
              style={styles.input}
              value={editName}
              onChangeText={setEditName}
              placeholder="Your name"
              placeholderTextColor={COLORS.placeholder}
              autoCapitalize="words"
            />
            <Text style={styles.inputLabel}>Email</Text>
            <Text style={styles.emailReadonly}>{user.email}</Text>
            <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={saveProfile} disabled={saving}>
              {saving ? <ActivityIndicator color={COLORS.onPrimary} /> : <Text style={styles.saveBtnText}>Save</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  topBar: { paddingHorizontal: 20, paddingVertical: 12 },
  topTitle: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  content: { paddingHorizontal: 16, alignItems: 'center' },
  heroCard: {
    width: '100%',
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  cover: { height: 96, width: '100%' },
  coverCircleA: { position: 'absolute', width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.06)', top: -40, right: -20 },
  coverCircleB: { position: 'absolute', width: 90, height: 90, borderRadius: 45, backgroundColor: 'rgba(255,255,255,0.04)', bottom: -20, left: 24 },
  heroBody: { alignItems: 'center', paddingHorizontal: 16, paddingBottom: 18, marginTop: -46 },
  avatarRing: {
    width: 100, height: 100, borderRadius: 50, padding: 4,
    backgroundColor: COLORS.card, borderWidth: 3, borderColor: COLORS.primary, marginBottom: 10,
  },
  avatarBadge: {
    position: 'absolute', right: 2, bottom: 2, width: 28, height: 28, borderRadius: 14,
    backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: COLORS.card,
  },
  name: { color: COLORS.text, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  levelHint: { color: '#1D9BF0', fontSize: 12, fontWeight: '700', marginTop: 4 },
  handlePill: {
    marginTop: 6, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12,
    backgroundColor: COLORS.cardStrong, borderWidth: 1, borderColor: COLORS.border,
  },
  handleText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  email: { color: COLORS.muted, fontSize: 13, marginTop: 6 },
  statStrip: {
    flexDirection: 'row', alignItems: 'center', marginTop: 16, width: '100%',
    backgroundColor: COLORS.cardStrong, borderRadius: 16, paddingVertical: 12,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statNum: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  statCaption: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: 28, backgroundColor: COLORS.border },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, width: '100%' },
  editBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 12,
  },
  editBtnText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 14 },
  iconBtn: {
    width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.cardStrong, borderWidth: 1, borderColor: COLORS.border,
  },
  statsRow: { flexDirection: 'row', gap: 12, width: '100%', marginBottom: 12 },
  statCard: {
    backgroundColor: COLORS.card, borderRadius: 16, padding: 14,
    borderWidth: 1, borderColor: COLORS.border, gap: 4,
  },
  tileTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700', marginTop: 4 },
  statLabel: { color: COLORS.muted, fontSize: 12 },
  trendBlock: {
    width: '100%', marginBottom: 16, padding: 14, borderRadius: 16,
    backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border,
  },
  trendHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  trendTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  trendSeeAll: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  trendBlurb: { color: COLORS.muted, fontSize: 12, lineHeight: 17, marginBottom: 12 },
  trendEmpty: { color: COLORS.textSecondary, fontSize: 13, paddingVertical: 10 },
  trendRow: { gap: 12, paddingRight: 4 },
  trendCard: { width: 140 },
  trendImg: { width: 140, height: 160, borderRadius: 14, backgroundColor: COLORS.cardStrong },
  trendRank: {
    position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10,
  },
  trendRankText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  trendMeta: { color: COLORS.textSecondary, fontSize: 11, marginTop: 6, fontWeight: '600' },
  menuItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%',
    backgroundColor: COLORS.card, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 14,
    marginBottom: 8, borderWidth: 1, borderColor: COLORS.border,
  },
  menuText: { flex: 1, color: COLORS.text, fontSize: 15, fontWeight: '600' },
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginTop: 24, paddingVertical: 14, paddingHorizontal: 24, borderRadius: 12,
    borderWidth: 1, borderColor: COLORS.danger + '55', width: '100%',
  },
  logoutText: { color: COLORS.danger, fontSize: 15, fontWeight: '600' },
  deleteBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginTop: 12, paddingVertical: 14, paddingHorizontal: 24, borderRadius: 12,
    backgroundColor: COLORS.danger + '18', width: '100%',
  },
  deleteText: { color: COLORS.danger, fontSize: 15, fontWeight: '600' },
  emptyTitle: { color: COLORS.text, fontSize: 18, textAlign: 'center', marginBottom: 20 },
  primaryBtn: {
    backgroundColor: COLORS.primary, paddingVertical: 14, paddingHorizontal: 32,
    borderRadius: 12, alignSelf: 'center',
  },
  primaryBtnText: { color: COLORS.onPrimary, fontWeight: '600', fontSize: 16 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: COLORS.card, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 20, borderWidth: 1, borderColor: COLORS.border,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  modalAvatarWrap: { alignItems: 'center', marginBottom: 20 },
  changePhotoText: { color: COLORS.primary, marginTop: 8, fontSize: 14, fontWeight: '600' },
  inputLabel: { color: COLORS.muted, fontSize: 12, marginBottom: 6 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: COLORS.border,
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: COLORS.text,
    fontSize: 15, marginBottom: 14,
  },
  emailReadonly: { color: COLORS.text, fontSize: 15, marginBottom: 20, opacity: 0.8 },
  saveBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  saveBtnText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 16 },
});
