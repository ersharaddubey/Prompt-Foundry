import { themed } from '../../utils/themed';
import React, { memo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, TouchableWithoutFeedback, Animated, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Avatar from '../Avatar';
import { COLORS } from '../../constants/config';
import { formatCount, timeAgo } from '../../utils/format';
import { thumb } from '../../utils/thumb';

// One Instagram-style post: creator row, image (double-tap to like), Like / Comment / Remix / Save, prompt.
function PostCard({ item, rank, rankIcon, badge, onLike, onSave, onComment, onRemix, onMenu, onCopy, onCreator }) {
  const [open, setOpen] = useState(false);
  const heart = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const lastTap = useRef(0);
  const readOnly = !!item.status && item.status !== 'approved';
  const prompt = item.promptText || '';
  const long = prompt.length > 140;

  const burst = () => {
    heart.setValue(0);
    Animated.sequence([
      Animated.spring(heart, { toValue: 1, friction: 5, useNativeDriver: true }),
      Animated.delay(350),
      Animated.timing(heart, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start();
  };

  const bounce = () => {
    pop.setValue(0.7);
    Animated.spring(pop, { toValue: 1, friction: 3, useNativeDriver: true }).start();
  };

  const onImagePress = () => {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      lastTap.current = 0;
      if (readOnly) return;
      burst();
      if (!item.liked) onLike(item);
    } else {
      lastTap.current = now;
    }
  };

  const likePress = () => { if (!item.liked) bounce(); onLike(item); };

  return (
    <View style={styles.post}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.creatorRow} onPress={() => onCreator?.(item.creator)} activeOpacity={0.8}>
          <Avatar avatar={item.creator?.avatar} name={item.creator?.name} size={36} />
          <View style={{ flex: 1 }}>
            <View style={styles.nameRow}>
              <Text style={styles.creator} numberOfLines={1}>{item.creator?.name || 'Prompt Foundry Creator'}</Text>
              {!!item.creator?.blueTick && (
                <Ionicons name="checkmark-circle" size={15} color="#1D9BF0" style={{ marginLeft: 2 }} />
              )}
              {!!badge && <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View>}
            </View>
            <Text style={styles.meta}>{readOnly ? (item.status === 'rejected' ? 'Not approved' : 'Under review') : timeAgo(item.createdAt)}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onMenu(item)} hitSlop={12} style={styles.menuBtn}>
          <Ionicons name="ellipsis-horizontal" size={20} color={COLORS.textSecondary} />
        </TouchableOpacity>
      </View>

      <TouchableWithoutFeedback onPress={onImagePress}>
        <View style={styles.imageWrap}>
          <Image source={{ uri: thumb(item.imageUrl, 800) }} style={styles.image} contentFit="cover" />
          {!!rank && (
            <View style={styles.rank}>
              <Ionicons name={rankIcon || 'flame'} size={12} color={COLORS.text} />
              <Text style={styles.rankText}>#{rank}</Text>
            </View>
          )}
          <Animated.View pointerEvents="none" style={[styles.bigHeart, { opacity: heart, transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.1] }) }] }]}>
            <Ionicons name="heart" size={96} color={COLORS.text} />
          </Animated.View>
        </View>
      </TouchableWithoutFeedback>

      {!readOnly && (
        <View style={styles.actions}>
          <TouchableOpacity style={styles.action} onPress={likePress} hitSlop={8}>
            <Animated.View style={{ transform: [{ scale: pop }] }}>
              <Ionicons name={item.liked ? 'heart' : 'heart-outline'} size={26} color={item.liked ? COLORS.danger : COLORS.text} />
            </Animated.View>
            <Text style={styles.count}>{formatCount(item.likeCount)}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.action} onPress={() => onComment(item)} hitSlop={8}>
            <Ionicons name="chatbubble-outline" size={24} color={COLORS.text} />
            <Text style={styles.count}>{formatCount(item.commentCount)}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.remixBtn} onPress={() => onRemix(item)} hitSlop={6}>
            <Ionicons name="repeat" size={20} color={COLORS.onPrimary} />
            <Text style={styles.remixText}>Remix{item.remixCount ? ` · ${formatCount(item.remixCount)}` : ''}</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
          <TouchableOpacity onPress={() => onSave(item)} hitSlop={10}>
            <Ionicons name={item.saved ? 'bookmark' : 'bookmark-outline'} size={25} color={COLORS.text} />
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.body}>
        {!readOnly && <Text style={styles.likes}>{formatCount(item.likeCount)} {item.likeCount === 1 ? 'like' : 'likes'}</Text>}
        {!!item.caption && (
          <Text style={styles.caption}><Text style={styles.captionName}>{item.creator?.name || 'Creator'} </Text>{item.caption}</Text>
        )}

        <View style={styles.promptBox}>
          <View style={styles.promptHead}>
            <Ionicons name="sparkles-outline" size={12} color={COLORS.primary2} />
            <Text style={styles.promptLabel}>PROMPT</Text>
            <View style={{ flex: 1 }} />
            <TouchableOpacity style={styles.copyBtn} onPress={() => onCopy(item)} hitSlop={8}>
              <Ionicons name="copy-outline" size={13} color={COLORS.muted} />
              <Text style={styles.copyText}>Copy</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.promptText} numberOfLines={open ? undefined : 3}>{prompt}</Text>
          {long && (
            <TouchableOpacity onPress={() => setOpen((v) => !v)} hitSlop={8}>
              <Text style={styles.more}>{open ? 'Show less' : 'Show more'}</Text>
            </TouchableOpacity>
          )}
        </View>

        {!readOnly && item.commentCount > 0 && (
          <TouchableOpacity onPress={() => onComment(item)} hitSlop={6}>
            <Text style={styles.viewComments}>View all {formatCount(item.commentCount)} {item.commentCount === 1 ? 'comment' : 'comments'}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default memo(PostCard);

const styles = StyleSheet.create(themed({
  post: { borderBottomWidth: 1, borderBottomColor: COLORS.border, paddingBottom: 14, marginBottom: 6 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10 },
  creatorRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  creator: { color: COLORS.text, fontWeight: '800', fontSize: 13.5, flexShrink: 1 },
  meta: { color: COLORS.muted, fontSize: 11, marginTop: 1 },
  badge: { borderWidth: 1, borderColor: COLORS.primary2, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  badgeText: { color: COLORS.primary, fontSize: 8.5, fontWeight: '800', letterSpacing: 0.6 },
  menuBtn: { padding: 4 },
  imageWrap: { width: '100%', aspectRatio: 0.8, backgroundColor: COLORS.card },
  image: { width: '100%', height: '100%' },
  rank: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(14,17,20,0.78)', borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 9, paddingVertical: 4 },
  rankText: { color: COLORS.text, fontSize: 12, fontWeight: '800' },
  bigHeart: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 12, paddingTop: 10 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  count: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  remixBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.primary, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 6 },
  remixText: { color: COLORS.onPrimary, fontSize: 12, fontWeight: '800' },
  body: { paddingHorizontal: 12, paddingTop: 8 },
  likes: { color: COLORS.text, fontWeight: '800', fontSize: 13, marginBottom: 4 },
  caption: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 18, marginBottom: 8 },
  captionName: { color: COLORS.text, fontWeight: '800' },
  promptBox: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 10, marginTop: 2 },
  promptHead: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 },
  promptLabel: { color: COLORS.primary2, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  copyText: { color: COLORS.muted, fontSize: 11, fontWeight: '700' },
  promptText: { color: COLORS.textSecondary, fontSize: 12.5, lineHeight: 18 },
  more: { color: COLORS.primary, fontSize: 11.5, fontWeight: '700', marginTop: 5 },
  viewComments: { color: COLORS.muted, fontSize: 12.5, marginTop: 9 },
}));
