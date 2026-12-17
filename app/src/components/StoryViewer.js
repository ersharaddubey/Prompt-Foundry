import { COLORS } from '../constants/config';
import React, { useEffect, useRef } from 'react';
import { View, TouchableOpacity, Pressable, StyleSheet, Modal, Animated, Alert, Linking } from 'react-native';
import { Text } from '../i18n/components';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { timeLeft } from '../utils/storyGroups';

const SLIDE_MS = 6000;

// Full-screen Story viewer. It opens right where the circle was tapped (no page change).
// viewer = { ownerId, name, slides, index } | null
export default function StoryViewer({ viewer, setViewer, myId, onClose, onSlideDeleted }) {
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  const viewedRef = useRef(new Set());
  const goNextRef = useRef(() => {});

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
    progress.setValue(0);
    const anim = Animated.timing(progress, { toValue: 1, duration: SLIDE_MS, useNativeDriver: false });
    anim.start(({ finished }) => { if (finished) goNextRef.current(); });
    return () => anim.stop();
  }, [slide?._id]);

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
        <Image source={{ uri: slide.imageUrl }} style={styles.viewerImage} contentFit="contain" />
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
            <TouchableOpacity onPress={close} style={styles.viewerClose}><Ionicons name="close" size={28} color={COLORS.text} /></TouchableOpacity>
          </View>
        </View>
        {!!slide.caption && <View style={[styles.captionWrap, { bottom: insets.bottom + (isMine ? 82 : 24) }]} pointerEvents="none"><Text style={styles.viewerCaption}>{slide.caption}</Text></View>}
        {isAd && !!slide.linkUrl && <TouchableOpacity onPress={() => Linking.openURL(slide.linkUrl).catch(() => Alert.alert('Could not open link'))} style={[styles.deleteStory, { bottom: insets.bottom + 22, alignSelf: 'center', right: undefined }]}><Ionicons name="open-outline" size={20} color={COLORS.onPrimary} /><Text style={styles.deleteText}>Learn more</Text></TouchableOpacity>}
        {isMine && <TouchableOpacity onPress={deleteSlide} style={[styles.deleteStory, { bottom: insets.bottom + 22 }]}><Ionicons name="trash-outline" size={20} color={COLORS.onPrimary} /><Text style={styles.deleteText}>{viewer.slides.length > 1 ? 'Delete this photo' : 'Delete Story'}</Text></TouchableOpacity>}
      </View>}
    </Modal>
  );
}

const styles = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: COLORS.cardStrong, justifyContent: 'center' },
  viewerImage: { width: '100%', height: '100%' },
  tapZones: { ...StyleSheet.absoluteFillObject, flexDirection: 'row' },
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
});
