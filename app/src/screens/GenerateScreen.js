import * as Sentry from '@sentry/react-native';
import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
  Image, ActivityIndicator, Alert, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { CrossIndieBanner } from '@crossindie/react-native';
import * as ImagePicker from 'expo-image-picker';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';
import { showInterstitial } from '../utils/appaloo';

const RATIOS = ['1:1', '3:4', '4:3', '9:16', '16:9'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function GenerateScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams();
  const { user } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [ratio, setRatio] = useState('3:4');
  const [generating, setGenerating] = useState(false);
  const [queueMessage, setQueueMessage] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [localImage, setLocalImage] = useState(null);
  const [inspiration, setInspiration] = useState(null);

  useEffect(() => {
    if (params?.prompt) setPrompt(String(params.prompt));
    if (params?.inspirationId && params?.inspirationUrl) {
      setInspiration({
        id: String(params.inspirationId),
        url: String(params.inspirationUrl),
        title: params.inspirationTitle ? String(params.inspirationTitle) : '',
        creator: params.inspirationCreator ? String(params.inspirationCreator) : '',
        location: params.inspirationLocation ? String(params.inspirationLocation) : '',
      });
      setLocalImage({
        uri: String(params.inspirationUrl),
        name: `inspiration-${params.inspirationId}.jpg`,
        type: 'image/jpeg',
        fromInspiration: true,
      });
    }
  }, [params?.prompt, params?.inspirationId, params?.inspirationUrl]);

  const bottomPad = 72 + Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 0);

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') {
      Alert.alert('Permission needed', 'Gallery access required to select a reference image.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: true });
    if (!res.canceled && res.assets?.[0]) {
      const a = res.assets[0];
      setLocalImage({ uri: a.uri, name: a.fileName || `reference-${Date.now()}.jpg`, type: a.mimeType || 'image/jpeg' });
    }
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== 'granted') {
      Alert.alert('Permission needed', 'Camera access required.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.85, allowsEditing: true });
    if (!res.canceled && res.assets?.[0]) {
      const a = res.assets[0];
      setLocalImage({ uri: a.uri, name: a.fileName || `camera-${Date.now()}.jpg`, type: a.mimeType || 'image/jpeg' });
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError('Please enter a prompt describing the image.');
      return;
    }
    if (!user) {
      router.push('/login');
      return;
    }
    setGenerating(true);
    setError('');
    setResult(null);
    setQueueMessage('Submitting your request to the free community generator…');
    try {
      Sentry.addBreadcrumb({ category: 'generate', message: 'AI Horde generation started' });
      const body = new FormData();
      body.append('prompt', prompt.trim());
      body.append('ratio', ratio);
      if (localImage?.uri && /^https:\/\//i.test(localImage.uri)) {
        body.append('sourceImageUrl', localImage.uri);
      } else if (localImage?.uri) {
        body.append('image', {
          uri: localImage.uri,
          name: localImage.name || 'reference.jpg',
          type: localImage.type || 'image/jpeg',
        });
      }
      const submitted = await api.post('/generate/ai-horde', body, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
      });
      const jobId = submitted.data?.jobId;
      if (!jobId) throw new Error(submitted.data?.message || 'The generator did not return a job ID.');

      let completed = false;
      for (let attempt = 0; attempt < 90; attempt += 1) {
        await sleep(3000);
        const status = await api.get(`/generate/ai-horde/${jobId}`, { timeout: 30000 });
        if (status.data?.status === 'success' && status.data?.imageUrl) {
          setResult(status.data.imageUrl);
          setQueueMessage('Image generated and saved to your Prompt Foundry Gallery.');
          completed = true;
          if (inspiration?.id) {
            api.post(`/travel-memories/${inspiration.id}/inspire`, {
              generatedImageUrl: status.data.imageUrl, prompt: prompt.trim(), ratio,
            }).catch(() => {});
          }
          showInterstitial().catch(() => {});
          break;
        }
        const pos = status.data?.queuePosition;
        setQueueMessage(pos == null
          ? 'Your image is processing in the free community queue…'
          : `Waiting in the free community queue · position ${pos}`);
      }
      if (!completed) throw new Error('Generation is taking longer than expected. Open Gallery later; the job may still complete.');
    } catch (err) {
      Sentry.captureException(err);
      setError(err.response?.data?.message || err.message || 'Image generation failed.');
      setQueueMessage('');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Generate</Text>
        <TouchableOpacity style={styles.galleryLink} onPress={() => router.push('/gallery')}>
          <Ionicons name="images-outline" size={17} color={COLORS.primary} />
          <Text style={styles.galleryLinkText}>Gallery</Text>
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: bottomPad }} keyboardShouldPersistTaps="handled">
        <View style={styles.providerCard}>
          <View style={styles.providerIcon}><Ionicons name="sparkles" size={20} color={COLORS.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.providerTitle}>Free Community Image Generator</Text>
            <Text style={styles.providerSub}>AI Horde · no Puter · no paid API or in-app purchase</Text>
          </View>
          <View style={styles.freeTag}><Text style={styles.freeTagText}>FREE</Text></View>
        </View>

        {inspiration && (
          <View style={styles.inspireBanner}>
            <Text style={styles.inspireTitle}>Inspired by Travel Memory</Text>
            <Text style={styles.inspireMeta}>📸 @{inspiration.creator || 'creator'}{inspiration.location ? ` · 📍 ${inspiration.location}` : ''}</Text>
            {!!inspiration.title && <Text style={styles.inspireMeta}>{inspiration.title}</Text>}
            <TouchableOpacity onPress={() => { setInspiration(null); if (localImage?.fromInspiration) setLocalImage(null); }}>
              <Text style={styles.clearPrompt}>Clear inspiration</Text>
            </TouchableOpacity>
          </View>
        )}

        <Text style={styles.label}>Reference image (optional)</Text>
        {!localImage ? (
          <View style={styles.uploadRow}>
            <TouchableOpacity style={styles.uploadBtn} onPress={pickImage}>
              <Ionicons name="images-outline" size={22} color={COLORS.primary} /><Text style={styles.uploadBtnText}>Choose image</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.uploadBtn} onPress={takePhoto}>
              <Ionicons name="camera-outline" size={22} color={COLORS.primary} /><Text style={styles.uploadBtnText}>Camera</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.previewWrap}>
            <Image source={{ uri: localImage.uri }} style={styles.previewImg} />
            <TouchableOpacity style={styles.removeImg} onPress={() => setLocalImage(null)}>
              <Ionicons name="close-circle" size={28} color="#fff" />
            </TouchableOpacity>
          </View>
        )}

        <Text style={styles.label}>Prompt</Text>
        <TextInput
          style={styles.input}
          multiline
          numberOfLines={5}
          placeholder="Describe the image you want to create…"
          placeholderTextColor={COLORS.muted}
          value={prompt}
          onChangeText={setPrompt}
          textAlignVertical="top"
        />
        <Text style={styles.label}>Aspect ratio</Text>
        <View style={styles.ratioRow}>
          {RATIOS.map((item) => (
            <TouchableOpacity key={item} style={[styles.ratioChip, ratio === item && styles.ratioActive]} onPress={() => setRatio(item)}>
              <Text style={[styles.ratioText, ratio === item && styles.ratioTextActive]}>{item}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {!!error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
        {!!queueMessage && <Text style={styles.queueMessage}>{queueMessage}</Text>}
        <TouchableOpacity style={[styles.genBtn, generating && { opacity: 0.7 }]} onPress={handleGenerate} disabled={generating}>
          {generating ? <ActivityIndicator color="#fff" /> : <Ionicons name="sparkles" size={18} color="#fff" />}
          <Text style={styles.genBtnText}>{generating ? 'Generating…' : 'Generate image'}</Text>
        </TouchableOpacity>
        {!user && <TouchableOpacity onPress={() => router.push('/login')}><Text style={styles.loginHint}>Login required to generate</Text></TouchableOpacity>}

        {result && (
          <View style={styles.resultWrap}>
            <Text style={styles.resultTitle}>Your generated image</Text>
            <Image source={{ uri: result }} style={styles.resultImg} resizeMode="contain" />
            <TouchableOpacity style={styles.gallerySaveBtn} onPress={() => router.replace('/gallery')}>
              <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
              <Text style={styles.genBtnText}>Saved · Open Gallery</Text>
            </TouchableOpacity>
          </View>
        )}
        <View style={{ alignItems: 'center', marginTop: 20, marginBottom: 12 }}>
          <CrossIndieBanner appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" visible />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  galleryLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: COLORS.card },
  galleryLinkText: { color: COLORS.primary, fontWeight: '700', fontSize: 13 },
  providerCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: 14, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, marginBottom: 18 },
  providerIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(13,148,136,0.15)' },
  providerTitle: { color: COLORS.text, fontWeight: '700', fontSize: 14 },
  providerSub: { color: COLORS.muted, fontSize: 11, marginTop: 4 },
  freeTag: { backgroundColor: 'rgba(74,222,128,0.14)', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },
  freeTagText: { color: COLORS.success, fontSize: 10, fontWeight: '800' },
  inspireBanner: { backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.primary, padding: 12, marginBottom: 16 },
  inspireTitle: { color: COLORS.primary, fontWeight: '700', fontSize: 13, marginBottom: 4 },
  inspireMeta: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  label: { color: COLORS.muted, fontSize: 12, fontWeight: '700', marginBottom: 8, marginTop: 5, letterSpacing: 0.5, textTransform: 'uppercase' },
  uploadRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  uploadBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderStyle: 'dashed', borderRadius: 14, paddingVertical: 18 },
  uploadBtnText: { color: COLORS.text, fontWeight: '600', fontSize: 13 },
  previewWrap: { marginBottom: 16, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  previewImg: { width: '100%', height: 200 },
  removeImg: { position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 14 },
  input: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 14, color: COLORS.text, fontSize: 15, minHeight: 120, marginBottom: 14 },
  clearPrompt: { color: COLORS.primary, fontSize: 13, fontWeight: '600', marginTop: 8 },
  ratioRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  ratioChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  ratioActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  ratioText: { color: COLORS.muted, fontSize: 13, fontWeight: '600' },
  ratioTextActive: { color: '#fff' },
  errorBox: { backgroundColor: 'rgba(239,68,68,0.12)', borderColor: 'rgba(239,68,68,0.35)', borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 12 },
  errorText: { color: COLORS.danger, fontSize: 13 },
  queueMessage: { color: COLORS.muted, fontSize: 12, lineHeight: 18, marginBottom: 12, textAlign: 'center' },
  genBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, marginBottom: 12 },
  genBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  loginHint: { textAlign: 'center', color: COLORS.primary, marginBottom: 16, fontSize: 13 },
  resultWrap: { marginTop: 8 },
  resultTitle: { color: COLORS.text, fontWeight: '700', fontSize: 16, marginBottom: 8 },
  resultImg: { width: '100%', height: 360, borderRadius: 14, backgroundColor: COLORS.card },
  gallerySaveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, marginTop: 12 },
});
