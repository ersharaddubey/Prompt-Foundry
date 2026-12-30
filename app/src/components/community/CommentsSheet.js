import { themed } from '../../utils/themed';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, Modal, Keyboard, Platform, ActivityIndicator, Alert, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api from '../../api/client';
import Avatar from '../Avatar';
import { COLORS } from '../../constants/config';
import { timeAgo } from '../../utils/format';

const apiMessage = (e) => e?.response?.data?.message || e?.message || 'Something went wrong.';

// Bottom sheet with a post's comments (newest first) and a box to add one.
export default function CommentsSheet({ post, user, onClose, onLogin, onCountChange }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [kb, setKb] = useState(0);
  const postId = post?._id;
  const alive = useRef(true);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setKb(e.endCoordinates?.height || 0));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(0));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const load = useCallback(async (nextPage = 1) => {
    if (!postId) return;
    try {
      const { data } = await api.get(`/community/${postId}/comments`, { params: { page: nextPage, limit: 30 } });
      if (!alive.current) return;
      setItems((prev) => (nextPage === 1 ? data.items : [...prev, ...data.items.filter((c) => !prev.some((p) => p._id === c._id))]));
      setPage(nextPage);
      setHasMore(!!data.hasMore);
      setError('');
    } catch (e) {
      if (alive.current) setError(apiMessage(e));
    } finally {
      if (alive.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [postId]);

  useEffect(() => {
    setItems([]); setText(''); setError(''); setLoading(!!postId);
    if (postId) load(1);
  }, [postId, load]);

  const send = async () => {
    const value = text.trim();
    if (!value || sending) return;
    if (!user) { onLogin?.(); return; }
    setSending(true);
    try {
      const { data } = await api.post(`/community/${postId}/comments`, { text: value });
      setItems((prev) => [data.comment, ...prev]);
      setText('');
      onCountChange?.(postId, data.commentCount);
    } catch (e) {
      Alert.alert('Could not comment', apiMessage(e));
    } finally { setSending(false); }
  };

  const remove = (comment) => {
    Alert.alert('Delete comment', 'Remove this comment?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            const { data } = await api.delete(`/community/${postId}/comments/${comment._id}`);
            setItems((prev) => prev.filter((c) => c._id !== comment._id));
            onCountChange?.(postId, data.commentCount);
          } catch (e) { Alert.alert('Could not delete', apiMessage(e)); }
        },
      },
    ]);
  };

  const sheetHeight = Math.min(height * 0.78, height - kb - insets.top - 16);

  return (
    <Modal visible={!!post} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { height: sheetHeight, marginBottom: kb, paddingBottom: kb ? 0 : insets.bottom }]}>
          <View style={styles.grabber} />
          <View style={styles.head}>
            <Text style={styles.title}>Comments</Text>
            <TouchableOpacity onPress={onClose} hitSlop={12}><Ionicons name="close" size={22} color={COLORS.text} /></TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.center}><ActivityIndicator color={COLORS.primary} /></View>
          ) : (
            <FlatList
              data={items}
              keyExtractor={(c) => String(c._id)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 14, flexGrow: 1 }}
              onEndReachedThreshold={0.4}
              onEndReached={() => { if (hasMore && !loadingMore) { setLoadingMore(true); load(page + 1); } }}
              ListEmptyComponent={
                <View style={styles.center}>
                  <Ionicons name="chatbubbles-outline" size={34} color={COLORS.muted} />
                  <Text style={styles.empty}>{error || 'No comments yet. Start the conversation.'}</Text>
                  {!!error && <TouchableOpacity onPress={() => { setLoading(true); load(1); }}><Text style={styles.retry}>Try again</Text></TouchableOpacity>}
                </View>
              }
              ListFooterComponent={loadingMore ? <ActivityIndicator color={COLORS.primary} style={{ margin: 12 }} /> : null}
              renderItem={({ item }) => (
                <View style={styles.comment}>
                  <Avatar avatar={item.user?.avatar} name={item.user?.name} size={32} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.text}><Text style={styles.name}>{item.user?.name || 'Creator'}  </Text>{item.text}</Text>
                    <Text style={styles.time}>{timeAgo(item.createdAt)}</Text>
                  </View>
                  {item.canDelete && (
                    <TouchableOpacity onPress={() => remove(item)} hitSlop={10}><Ionicons name="trash-outline" size={16} color={COLORS.muted} /></TouchableOpacity>
                  )}
                </View>
              )}
            />
          )}

          <View style={styles.inputRow}>
            <Avatar avatar={user?.avatar} name={user?.name || 'U'} size={32} />
            <TextInput
              value={text}
              onChangeText={setText}
              onFocus={() => { if (!user) { Keyboard.dismiss(); onLogin?.(); } }}
              placeholder={user ? 'Add a comment…' : 'Sign in to comment'}
              placeholderTextColor={COLORS.placeholder}
              style={styles.input}
              maxLength={300}
              multiline
            />
            <TouchableOpacity onPress={send} disabled={!text.trim() || sending} hitSlop={8}>
              {sending ? <ActivityIndicator color={COLORS.primary} /> : <Text style={[styles.post, !text.trim() && { opacity: 0.35 }]}>Post</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create(themed({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { backgroundColor: COLORS.bg2, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderBottomWidth: 0, borderColor: COLORS.border, overflow: 'hidden' },
  grabber: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: COLORS.border, marginTop: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  empty: { color: COLORS.muted, textAlign: 'center', fontSize: 13 },
  retry: { color: COLORS.primary, fontWeight: '800', fontSize: 13, marginTop: 4 },
  comment: { flexDirection: 'row', gap: 10, marginBottom: 16, alignItems: 'flex-start' },
  name: { color: COLORS.text, fontWeight: '800' },
  text: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 18 },
  time: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.bg2 },
  input: { flex: 1, maxHeight: 90, color: COLORS.text, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 8, fontSize: 13 },
  post: { color: COLORS.primary, fontWeight: '800', fontSize: 14 },
}));
