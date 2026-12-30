import { themed } from '../../utils/themed';
import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Avatar from '../Avatar';
import { COLORS } from '../../constants/config';
import { formatCount } from '../../utils/format';
import { thumb } from '../../utils/thumb';

// Instagram "stories" style row of rings. Tapping one shows that creator's posts.
export function CreatorRingRow({ creators, activeId, onPress }) {
  if (!creators?.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ringRow}>
      {creators.map((c) => {
        const active = String(activeId) === String(c._id);
        return (
          <TouchableOpacity key={c._id} style={styles.ringItem} onPress={() => onPress(c)} activeOpacity={0.8}>
            <LinearGradient
              colors={active ? [COLORS.text, COLORS.text] : [COLORS.text, COLORS.primary2, COLORS.primary]}
              start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }}
              style={styles.ring}
            >
              <View style={styles.ringInner}><Avatar avatar={c.avatar} name={c.name} size={54} /></View>
            </LinearGradient>
            <Text style={[styles.ringName, active && { color: COLORS.text }]} numberOfLines={1}>{c.name}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

// Bigger cards for the New Creators and Featured Creators tabs, with a Follow button.
export function CreatorCardRow({ creators, activeId, onPress, onFollow }) {
  if (!creators?.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardRow}>
      {creators.map((c) => {
        const active = String(activeId) === String(c._id);
        return (
          <TouchableOpacity key={c._id} style={[styles.card, active && { borderColor: COLORS.primary }]} onPress={() => onPress(c)} activeOpacity={0.85}>
            <View style={styles.cover}>
              {!!c.cover && <Image source={{ uri: thumb(c.cover, 400) }} style={StyleSheet.absoluteFill} contentFit="cover" />}
              <LinearGradient colors={['rgba(14,17,20,0)', 'rgba(26,31,36,1)']} style={StyleSheet.absoluteFill} />
            </View>
            <View style={styles.cardAvatar}><Avatar avatar={c.avatar} name={c.name} size={46} /></View>
            <Text style={styles.cardName} numberOfLines={1}>{c.name}</Text>
            <Text style={styles.cardStats} numberOfLines={1}>
              {formatCount(c.postCount)} {c.postCount === 1 ? 'post' : 'posts'} · {formatCount(c.likeCount)} likes
            </Text>
            {c.isSelf ? (
              <View style={[styles.follow, styles.followOn]}><Text style={styles.followOnText}>You</Text></View>
            ) : (
              <TouchableOpacity style={[styles.follow, c.isFollowing ? styles.followOn : styles.followOff]} onPress={() => onFollow(c)} activeOpacity={0.85}>
                <Text style={c.isFollowing ? styles.followOnText : styles.followOffText}>{c.isFollowing ? 'Following' : 'Follow'}</Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create(themed({
  ringRow: { paddingHorizontal: 10, paddingVertical: 10, gap: 4 },
  ringItem: { width: 74, alignItems: 'center' },
  ring: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
  ringInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center' },
  ringName: { color: COLORS.muted, fontSize: 11, marginTop: 5, maxWidth: 70 },

  cardRow: { paddingHorizontal: 12, paddingVertical: 8, gap: 10 },
  card: { width: 150, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, overflow: 'hidden', paddingBottom: 12, alignItems: 'center' },
  cover: { width: '100%', height: 84, backgroundColor: COLORS.cardStrong },
  cardAvatar: { marginTop: -26, padding: 3, borderRadius: 30, backgroundColor: COLORS.card },
  cardName: { color: COLORS.text, fontWeight: '800', fontSize: 13, marginTop: 6, paddingHorizontal: 10 },
  cardStats: { color: COLORS.muted, fontSize: 10.5, marginTop: 2, marginBottom: 10, paddingHorizontal: 8 },
  follow: { borderRadius: 14, paddingHorizontal: 18, paddingVertical: 6, borderWidth: 1 },
  followOff: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  followOffText: { color: COLORS.onPrimary, fontWeight: '800', fontSize: 12 },
  followOn: { backgroundColor: 'transparent', borderColor: COLORS.border },
  followOnText: { color: COLORS.textSecondary, fontWeight: '700', fontSize: 12 },
}));
