import { themed } from '../utils/themed';
import { COLORS } from '../constants/config';
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Pressable, StyleSheet, Modal, Animated, Alert, Linking, FlatList, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { timeLeft } from '../utils/storyGroups';
import Avatar from './Avatar';
import { thumb } from '../utils/thumb';

const SLIDE_MS = 6000;

// Full-screen Story viewer. It opens right where the circle was tapped (no page change).
// viewer = { ownerId, name, slides, index } | null
export default function StoryViewer({ viewer, setViewer, myId, onClose, onSlideDeleted, onLikeChange }) {
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  const viewedRef = useRef(new Set());
  const goNextRef = useRef(() => {});
  const animRef = useRef(null);
  const pausedAtRef = useRef(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [likedMap, setLikedMap] = useState({});
  const [stats, setStats] = useState({});          // { [storyId]: { viewCount, likeCount } }
  const [people, setPeople] = useState({ loading: false, items: [] });
  const [followMap, setFollowMap] = useState({});  // { [userId]: true } followed from this sheet

  const slide = viewer ? viewer.slides[viewer.index] : null;
  const isAd = !!slide?.isAd;
  const isMine = !isAd && viewer ? viewer.ownerId === String(myId) : false;

  const close = () => {
    progress.stopAnimation();
    const viewed = new Set(viewedRef.current);
    viewedRef.current.clear();
    setViewer(null);
    if (onClose) onClose(viewed);
  };
  const goNext = () => {
    if (!viewer) return;
    if (viewer.index >= viewer.slides.length - 1) close();
    else setViewer({ ...viewer, index: viewer.index + 1 });
  };
  const goPrev = () => { if (viewer) setViewer({ ...viewer, index: Math.max(0, viewer.index - 1) }); };
  goNextRef.current = goNext;

  useEffect(() => {
    if (!slide) return undefined;
    if (!isMine && !isAd) {
      viewedRef.current.add(String(slide._id));
      api.post('/stories/' + slide._id + '/view').catch(() => {});
    }
    setSheetOpen(false);
    progress.setValue(0);
    const anim = Animated.timing(progress, { toValue: 1, duration: SLIDE_MS, useNativeDriver: false });
    animRef.current = anim;
    anim.start(({ finished }) => { if (finished) goNextRef.current(); });
    return () => { if (animRef.current) animRef.current.stop(); };
  }, [slide?._id]);

  // My own Story: keep the view / like counts fresh (like WhatsApp).
  const loadPeople = (id) => {
    setPeople((p) => ({ ...p, loading: true }));
    api.get('/stories/' + id + '/viewers')
      .then(({ data }) => {
        setStats((m) => ({ ...m, [id]: { viewCount: data.viewCount || 0, likeCount: data.likeCount || 0 } }));
        setPeople({ loading: false, items: Array.isArray(data.items) ? data.items : [] });
      })
      .catch(() => setPeople({ loading: false, items: [] }));
  };
  useEffect(() => {
    if (!slide || !isMine) return;
    setPeople({ loading: false, items: [] });
    loadPeople(String(slide._id));
  }, [slide?._id, isMine]);

  const openSheet = () => {
    progress.stopAnimation((v) => { pausedAtRef.current = v; });
    setSheetOpen(true);
    if (slide) loadPeople(String(slide._id));
  };
  const closeSheet = () => {
    setSheetOpen(false);
    const left = Math.max(0.05, 1 - pausedAtRef.current) * SLIDE_MS;
    const anim = Animated.timing(progress, { toValue: 1, duration: left, useNativeDriver: false });
    animRef.current = anim;
    anim.start(({ finished }) => { if (finished) goNextRef.current(); });
  };

  const isLiked = slide ? (likedMap[slide._id] ?? !!slide.liked) : false;
  const toggleLike = async () => {
    if (!slide || isMine || isAd) return;
    const id = String(slide._id);
    const next = !isLiked;
    setLikedMap((m) => ({ ...m, [slide._id]: next }));
    if (onLikeChange) onLikeChange(id, next);
    try { await api.post('/stories/' + id + '/like', { liked: next }); }
    catch (e) {
      setLikedMap((m) => ({ ...m, [slide._id]: !next }));
      if (onLikeChange) onLikeChange(id, !next);
    }
  };

  const followPerson = async (person) => {
    setFollowMap((m) => ({ ...m, [person._id]: true }));
    try { await api.post('/follow/' + person._id); }
    catch (e) {
      setFollowMap((m) => ({ ...m, [person._id]: false }));
      Alert.alert('Could not follow', e.response?.data?.message || e.message);
    }
  };

  const mineStats = slide && isMine ? (stats[String(slide._id)] || { viewCount: slide.viewCount || 0, likeCount: slide.likeCount || 0 }) : null;

  const reportSlide = () => {
    if (!slide || isMine || isAd) return;
    const id = slide._id;
    progress.stopAnimation((v) => { pausedAtRef.current = v; });
    const send = async (reason) => {
      try {
        await api.post('/stories/' + id + '/report', { reason });
        Alert.alert('Thanks', 'Report submitted for review.');
        if (onSlideDeleted) onSlideDeleted(id);
        const rest = viewer.slides.filter((x) => x._id !== id);
        if (!rest.length) close();
        else setViewer({ ...viewer, slides: rest, index: Math.min(viewer.index, rest.length - 1) });
      } catch (e) { Alert.alert('Could not report', e.response?.data?.message || e.message); closeSheet(); }
    };
    // Android alerts allow three buttons; tapping outside cancels.
    Alert.alert('Report Story', 'Why are you reporting this? Tap outside to cancel.', [
      { text: 'Copyright', onPress: () => send('copyright') },
      { text: 'Inappropriate', onPress: () => send('inappropriate') },
      { text: 'Spam', onPress: () => send('spam') },
    ], { cancelable: true, onDismiss: closeSheet });
  };

  const deleteSlide = () => {
    if (!viewer || !isMine || !slide) return;
    Alert.alert('Delete this photo?', viewer.slides.length > 1 ? 'Only this photo is removed from this Story.' : 'This Story will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          await api.delete('/stories/' + slide._id);
          if (onSlideDeleted) onSlideDeleted(slide._id);
          const rest = viewer.slides.filter((x) => x._id !== slide._id);
          if (!rest.length) { progress.stopAnimation(); setViewer(null); }
          else setViewer({ ...viewer, slides: rest, index: Math.min(viewer.index, rest.length - 1) });
        } catch (e) { Alert.alert('Could not delete Story', e.response?.data?.message || e.message); }
      } },
    ]);
  };

  return (
    <Modal visible={!!viewer} animationType="fade" statusBarTranslucent onRequestClose={close}>
      {viewer && slide && <View style={styles.viewer}>
        <Image source={{ uri: thumb(slide.imageUrl, 1080) }} style={styles.viewerImage} contentFit="contain" />
        <View style={styles.tapZones}>
          <Pressable style={styles.tapPrev} onPress={goPrev} accessibilityLabel="Previous photo" />
          <Pressable style={styles.tapNext} onPress={goNext} accessibilityLabel="Next photo" />
        </View>
        <View style={[styles.viewerTop, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <View style={styles.progressRow} pointerEvents="none">
            {viewer.slides.map((s, i) => (
              <View key={String(s._id)} style={styles.progress}>
                {i < viewer.index ? <View style={styles.progressFill} />
                  : i === viewer.index ? <Animated.View style={[styles.progressFill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} /> : null}
              </View>
            ))}
          </View>
          <View style={styles.viewerHeader}>
            <Text style={styles.viewerName} numberOfLines={1}>{isAd ? 'Sponsored' : `${viewer.name || 'Story'} · ${timeLeft(slide.expiresAt)}`}{viewer.slides.length > 1 ? ` · ${viewer.index + 1}/${viewer.slides.length}` : ''}</Text>
            {!isMine && !isAd && <TouchableOpacity onPress={reportSlide} style={styles.viewerClose} accessibilityLabel="Report Story"><Ionicons name="flag-outline" size={24} color={COLORS.text} /></TouchableOpacity>}
            <TouchableOpacity onPress={close} style={styles.viewerClose}><Ionicons name="close" size={28} color={COLORS.text} /></TouchableOpacity>
          </View>
        </View>
        {!!slide.caption && <View style={[styles.captionWrap, { bottom: insets.bottom + (isMine ? 82 : 24) }]} pointerEvents="none"><Text style={styles.viewerCaption}>{slide.caption}</Text></View>}
        {isAd && !!slide.linkUrl && <TouchableOpacity onPress={() => Linking.openURL(slide.linkUrl).catch(() => Alert.alert('Could not open link'))} style={[styles.deleteStory, { bottom: insets.bottom + 22, alignSelf: 'center', right: undefined }]}><Ionicons name="open-outline" size={20} color={COLORS.onPrimary} /><Text style={styles.deleteText}>Learn more</Text></TouchableOpacity>}
        {isMine && mineStats && <TouchableOpacity onPress={openSheet} activeOpacity={0.85} style={[styles.statsPill, { bottom: insets.bottom + 22 }]} accessibilityLabel="Who viewed this Story">
          <Ionicons name="eye-outline" size={20} color={COLORS.text} />
          <Text style={styles.statsText}>{mineStats.viewCount}</Text>
          <Ionicons name="heart" size={17} color="#FF4D6D" style={{ marginLeft: 8 }} />
          <Text style={styles.statsText}>{mineStats.likeCount}</Text>
        </TouchableOpacity>}
        {!isMine && !isAd && <TouchableOpacity onPress={toggleLike} activeOpacity={0.85} style={[styles.likeBtn, { bottom: insets.bottom + 22 }]} accessibilityLabel={isLiked ? 'Unlike' : 'Like'}>
          <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={28} color={isLiked ? '#FF4D6D' : COLORS.text} />
        </TouchableOpacity>}
        {isMine && <TouchableOpacity onPress={deleteSlide} style={[styles.deleteStory, { bottom: insets.bottom + 22 }]}><Ionicons name="trash-outline" size={20} color={COLORS.onPrimary} /><Text style={styles.deleteText}>{viewer.slides.length > 1 ? 'Delete this photo' : 'Delete Story'}</Text></TouchableOpacity>}
        {isMine && sheetOpen && <View style={styles.sheetLayer}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeSheet} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Viewed by {mineStats?.viewCount || 0}  ·  ♥ {mineStats?.likeCount || 0}</Text>
              <TouchableOpacity onPress={closeSheet}><Ionicons name="close" size={24} color={COLORS.text} /></TouchableOpacity>
            </View>
            {people.loading && !people.items.length ? <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 24 }} /> : (
              <FlatList
                data={people.items}
                keyExtractor={(u) => String(u._id)}
                ListEmptyComponent={<Text style={styles.sheetEmpty}>No views yet.</Text>}
                renderItem={({ item: u }) => {
                  const following = u.following || !!followMap[u._id];
                  return (
                    <View style={styles.personRow}>
                      <Avatar avatar={u.avatar} name={u.name} size={42} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.personName} numberOfLines={1}>{u.name || 'User'}</Text>
                        {u.profileId ? <Text style={styles.personHandle} numberOfLines={1}>@{u.profileId}</Text> : null}
                      </View>
                      {u.liked && <Ionicons name="heart" size={20} color="#FF4D6D" />}
                      {following
                        ? <Text style={styles.followingText}>Following</Text>
                        : <TouchableOpacity style={styles.followBtn} onPress={() => followPerson(u)} activeOpacity={0.85}><Text style={styles.followBtnText}>Follow</Text></TouchableOpacity>}
                    </View>
                  );
                }}
              />
            )}
          </View>
        </View>}
      </View>}
    </Modal>
  );
}

const styles = StyleSheet.create(themed({
  viewer: { flex: 1, backgroundColor: COLORS.cardStrong, justifyContent: 'center' },
  viewerImage: { width: '100%', height: '100%' },
  tapZones: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  tapPrev: { flex: 1 },
  tapNext: { flex: 2 },
  viewerTop: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 14 },
  progressRow: { flexDirection: 'row', gap: 4 },
  progress: { flex: 1, height: 3, backgroundColor: 'rgba(242,244,245,0.25)', borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 3, width: '100%', backgroundColor: COLORS.primary, borderRadius: 4 },
  viewerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12 },
  viewerName: { flex: 1, color: COLORS.text, fontSize: 14, fontWeight: '800' },
  viewerClose: { padding: 4 },
  captionWrap: { position: 'absolute', left: 18, right: 18, backgroundColor: 'rgba(26,31,36,0.92)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  viewerCaption: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  deleteStory: { position: 'absolute', right: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.primary, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 24 },
  deleteText: { color: COLORS.onPrimary, fontWeight: '700' },
  statsPill: { position: 'absolute', left: 16, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(26,31,36,0.92)', paddingVertical: 11, paddingHorizontal: 14, borderRadius: 24 },
  statsText: { color: COLORS.text, fontWeight: '800', fontSize: 15 },
  likeBtn: { position: 'absolute', right: 16, width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(26,31,36,0.92)' },
  sheetLayer: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { backgroundColor: COLORS.cardStrong, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '65%', paddingHorizontal: 16, paddingTop: 14 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sheetTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  sheetEmpty: { color: COLORS.muted, textAlign: 'center', paddingVertical: 24 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  personName: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  personHandle: { color: COLORS.muted, fontSize: 12, marginTop: 1 },
  followBtn: { backgroundColor: COLORS.primary, paddingVertical: 7, paddingHorizontal: 16, borderRadius: 18 },
  followBtnText: { color: COLORS.onPrimary, fontWeight: '800', fontSize: 13 },
  followingText: { color: COLORS.muted, fontWeight: '700', fontSize: 13 },
}));
