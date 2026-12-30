import { themed } from '../utils/themed';
import React, { useState, useEffect } from 'react';
import { View, TouchableOpacity, StyleSheet, Alert, ScrollView, Platform, Modal, ActivityIndicator, Linking } from 'react-native';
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
import { COLORS, API_URL, SHORT_BASE } from '../constants/config';
import { companionForLevel } from '../constants/profileCompanions';
import { referralLink, PLAY_URL } from '../utils/referral';
import { shareText } from '../utils/share';
import { adFreeMsLeft } from '../utils/adFree';
import { loadHiddenSide } from '../utils/hiddenSide';
import AdSlot from '../components/AdSlot';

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

  const inviteFriends = () => {
    const code = user.profileId || '';
    shareText(`Prompt Foundry 🎨 ${referralLink(code)}`).catch(() => {});
  };

  const rateApp = () =>
    Linking.openURL(PLAY_URL).catch(() => Alert.alert('Error', 'Could not open the Play Store.'));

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
    Alert.alert('Logout', 'Do you want to log out?', [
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
      'Are you sure? Your account will be permanently deleted.',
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

  const cardLevel = Math.max(hiddenSideLevel || 1, challengeLevel || 1);
  const companion = companionForLevel(cardLevel);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>Profile</Text>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}>
        <View style={[styles.companionCard, { shadowColor: companion.colors[0] }]}>
          <LinearGradient
            colors={companion.colors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.companionGradient}
          >
            <View style={styles.companionGlow} />
            <Text style={styles.companionEmoji}>{companion.emoji}</Text>
            <Text style={styles.companionName}>{companion.name}</Text>
            <Text style={styles.companionTitle}>{companion.title}</Text>
            <Text style={styles.companionBlurb}>{companion.blurb}</Text>
            <View style={styles.companionBadge}>
              <Text style={styles.companionBadgeText}>{companion.category}</Text>
            </View>
            <Text style={styles.companionLevel}>Level {cardLevel} card</Text>
          </LinearGradient>
          <View style={styles.companionFooter}>
            <TouchableOpacity
              style={styles.avatarRingSmall}
              onPress={() => setAvatarOpen(true)}
              disabled={uploadingAvatar}
              activeOpacity={0.85}
            >
              <Avatar avatar={user.avatar} name={user.name} size={44} />
            </TouchableOpacity>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.nameFooter} numberOfLines={1}>{user.name || 'User'}</Text>
                {blueTick && <Ionicons name="checkmark-circle" size={18} color="#1D9BF0" />}
              </View>
              {user.profileId ? <Text style={styles.handleFooter}>@{user.profileId}</Text> : null}
              <Text style={styles.emailFooter} numberOfLines={1}>{user.email}</Text>
            </View>
          </View>
          <View style={styles.statStrip}>
            <View style={styles.statItem}>
              <Text style={styles.statNum}>{creatorStats.loading ? '—' : creatorStats.images}</Text>
              <Text style={styles.statCaption}>Images</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNum}>{followStats.followers}</Text>
              <Text style={styles.statCaption}>Followers</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNum}>{followStats.following}</Text>
              <Text style={styles.statCaption}>Following</Text>
            </View>
          </View>
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.editBtn} onPress={openEdit} activeOpacity={0.85}>
              <Ionicons name="create-outline" size={18} color={COLORS.onPrimary} />
              <Text style={styles.editBtnText}>Edit Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={inviteFriends} activeOpacity={0.85}>
              <Ionicons name="share-social-outline" size={20} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>
        
        {/* ——— Games & Community ——— */}
        <Text style={styles.menuSection}>Games & Community</Text>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/business-game')}>
          <Ionicons name="dice-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Business Game</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/themes')}>
          <Ionicons name="color-palette-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Themes</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/team-hub')}>
          <Ionicons name="people-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Play as a Squad</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/hidden-side')}>
          <Ionicons name="planet-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Your Hidden Side</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/community')}>
          <Ionicons name="globe-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Creator Community</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/stories')}>
          <Ionicons name="albums-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Stories</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>


        {/* ——— Create & Edit ——— */}
        <Text style={styles.menuSection}>Create & Edit</Text>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/image-editor')}>
          <Ionicons name="color-wand-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Image Editor</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/(tabs)')}>
          <Ionicons name="sparkles-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Generate Image</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/gallery')}>
          <Ionicons name="images-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>My Gallery</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/favorites')}>
          <Ionicons name="heart-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Saved / Favorites</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        {/* ——— Activity ——— */}
        <Text style={styles.menuSection}>Activity</Text>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/generation-history')}>
          <Ionicons name="time-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Generation History</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/profile-tools?section=recent')}>
          <Ionicons name="eye-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Recently Viewed</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/profile-tools?section=stats')}>
          <Ionicons name="stats-chart-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Creator Stats</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuItem}
          onPress={() => router.push(user?.profileId ? `/follow?profileId=${user.profileId}` : '/follow')}
        >
          <Ionicons name="people-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Followers & Following</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        {/* ——— Account & Settings ——— */}
        <Text style={styles.menuSection}>Account & Settings</Text>

        <TouchableOpacity style={styles.menuItem} onPress={openEdit}>
          <Ionicons name="person-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Edit Profile</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => setAvatarOpen(true)}>
          <Ionicons name="happy-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Change Avatar</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/profile-tools?section=settings')}>
          <Ionicons name="settings-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Preferences</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={inviteFriends}>
          <Ionicons name="share-social-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Invite Friends</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/rewards')}>
          <Ionicons name="gift-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Rewards</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuItem}
          onPress={() => setCreditsOpen(true)}
        >
          <Ionicons name="diamond-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Refer & Ad-free</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => setLanguageOpen((v) => !v)}>
          <Ionicons name="language-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Challenge Language</Text>
          <Ionicons name={languageOpen ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.muted} />
        </TouchableOpacity>
        {languageOpen && CHALLENGE_LANGUAGES.map((item) => (
          <TouchableOpacity key={item.code} style={styles.menuItem} onPress={() => { setLang(item.code); setLanguageOpen(false); }}>
            <Ionicons name={lang === item.code ? 'radio-button-on' : 'radio-button-off'} size={20} color={COLORS.primary} />
            <Text style={styles.menuText}>{item.label}</Text>
          </TouchableOpacity>
        ))}

        {/* ——— Support ——— */}
        <Text style={styles.menuSection}>Support</Text>

        <TouchableOpacity style={styles.menuItem} onPress={rateApp}>
          <Ionicons name="star-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Rate App</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => router.push('/help')}>
          <Ionicons name="help-circle-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>Help & FAQ</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuItem}
          onPress={() => router.push('/about')}
        >
          <Ionicons name="information-circle-outline" size={22} color={COLORS.primary} />
          <Text style={styles.menuText}>About</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={COLORS.danger} />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.deleteBtn} onPress={handleDeleteProfile} disabled={deleting}>
          {deleting ? (
            <ActivityIndicator color={COLORS.danger} />
          ) : (
            <>
              <Ionicons name="trash-outline" size={20} color={COLORS.danger} />
              <Text style={styles.deleteText}>Delete Profile</Text>
            </>
          )}
        </TouchableOpacity>
      <TouchableOpacity onPress={() => Linking.openURL(`${SHORT_BASE}/terms.html`)} style={{ paddingTop: 14, alignItems: 'center' }}>
          <Text style={{ color: '#98A1AB', textDecorationLine: 'underline' }}>Terms of Service</Text>
        </TouchableOpacity>
      <TouchableOpacity onPress={() => Linking.openURL(`${SHORT_BASE}/privacy.html`)} style={{ padding: 14, alignItems: 'center' }}>
          <Text style={{ color: '#98A1AB', textDecorationLine: 'underline' }}>Privacy Policy</Text>
        </TouchableOpacity>
        <AdSlot placement="profile" />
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

      <Modal visible={creditsOpen} animationType="slide" transparent onRequestClose={() => setCreditsOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '85%', paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Refer & Ad-free</Text>
              <TouchableOpacity onPress={() => setCreditsOpen(false)}>
                <Ionicons name="close" size={24} color={COLORS.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Ad-free time</Text>
              <Text style={styles.modalTitle}>
                {adFreeMsLeft(user)
                  ? `${Math.floor(Math.ceil(adFreeMsLeft(user) / 60000) / 60)}h ${Math.ceil(adFreeMsLeft(user) / 60000) % 60}m left`
                  : 'Ads are on'}
              </Text>
              <Text style={styles.inputLabel}>Rules</Text>
              {[
                'Send your link to a friend.',
                'Your friend taps the link and downloads the app.',
                'They create the first account on that install with a new email.',
                'You get 24 ad-free hours, starting right away.',
                'If you have time left, the new 24 hours are added to it.',
                'Logging out and creating another account does not earn a reward.',
                'Referrals currently work on Android only.',
              ].map((rule, index) => (
                <Text key={rule} style={styles.ruleText}>{`${index + 1}. ${rule}`}</Text>
              ))}
              <Text style={styles.inputLabel}>Your refer link</Text>
              <Text style={styles.emailReadonly} selectable>{referralLink(user.profileId)}</Text>
              <TouchableOpacity style={styles.saveBtn} onPress={inviteFriends}>
                <Text style={styles.saveBtnText}>Share link</Text>
              </TouchableOpacity>
            </ScrollView>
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

const styles = StyleSheet.create(themed({
  container: { flex: 1, backgroundColor: 'transparent' },
  topBar: { paddingHorizontal: 20, paddingVertical: 12 },
  topTitle: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  content: { paddingHorizontal: 16, alignItems: 'center' },
  companionCard: {
    width: '100%',
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 18,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  companionGradient: {
    paddingTop: 28,
    paddingBottom: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
    minHeight: 280,
  },
  companionGlow: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255,255,255,0.12)',
    top: 20,
  },
  companionEmoji: { fontSize: 88, marginBottom: 8 },
  companionName: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  companionTitle: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 10,
  },
  companionBlurb: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: 8,
    marginBottom: 14,
  },
  companionBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  companionBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  companionLevel: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 10,
  },
  companionFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  avatarRingSmall: {
    width: 52,
    height: 52,
    borderRadius: 26,
    padding: 3,
    backgroundColor: COLORS.card,
    borderWidth: 2,
    borderColor: COLORS.border,
  },
  nameFooter: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  handleFooter: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 1 },
  emailFooter: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  statStrip: {
    flexDirection: 'row', alignItems: 'center', marginTop: 12, marginHorizontal: 12,
    backgroundColor: COLORS.cardStrong, borderRadius: 16, paddingVertical: 12,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statNum: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  statCaption: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: 28, backgroundColor: COLORS.border },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, marginBottom: 14, marginHorizontal: 12 },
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
  menuSection: {
    width: '100%',
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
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
  changePhotoText: { color: COLORS.primary, fontSize: 13, fontWeight: '600', marginTop: 8 },
  ruleText: { color: COLORS.text, fontSize: 14, lineHeight: 21, marginBottom: 6 },
  inputLabel: { color: COLORS.muted, fontSize: 12, fontWeight: '600', marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: COLORS.cardStrong, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, fontSize: 15,
  },
  emailReadonly: { color: COLORS.textSecondary, fontSize: 14, marginBottom: 8 },
  saveBtn: {
    marginTop: 18, backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: { color: COLORS.onPrimary, fontWeight: '700', fontSize: 16 },
}));
