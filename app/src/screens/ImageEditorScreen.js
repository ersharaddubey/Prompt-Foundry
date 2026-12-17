import AdBanner from '../components/AdBanner';
import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { Text } from '../i18n/components';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import api from '../api/client';
import { showInterstitial } from '../utils/appaloo';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/config';

const OPERATIONS = [
  { id: 'enhance', title: 'Enhance', detail: 'Improve contrast, color and sharpness', icon: 'sparkles-outline' },
  { id: 'square', title: 'Square crop', detail: 'Crop to a balanced 1:1 composition', icon: 'crop-outline' },
  { id: 'portrait', title: 'Portrait resize', detail: 'Crop to 3:4 portrait format', icon: 'phone-portrait-outline' },
  { id: 'landscape', title: 'Landscape resize', detail: 'Crop to 4:3 landscape format', icon: 'image-outline' },
];

export default function ImageEditorScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [source, setSource] = useState(null);
  const [operation, setOperation] = useState('enhance');
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState(null);

  const chooseImage = async () => {
    if (!user) { router.push('/login'); return; }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') {
      Alert.alert('Permission needed', 'Allow photo library access to choose an image.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: false, quality: 0.92,
    });
    if (!picked.canceled && picked.assets?.[0]) {
      const asset = picked.assets[0];
      setSource({ uri: asset.uri, name: asset.fileName || 'prompt-foundry-edit.jpg', type: asset.mimeType || 'image/jpeg' });
      setResult(null);
    }
  };

  const editImage = async () => {
    if (!source) { Alert.alert('Choose an image', 'Select a photo before applying an edit.'); return; }
    if (!user) { router.push('/login'); return; }
    setWorking(true);
    try {
      const body = new FormData();
      body.append('operation', operation);
      body.append('image', { uri: source.uri, name: source.name, type: source.type });
      const { data } = await api.post('/generate/edit-image', body, {
        headers: { 'Content-Type': 'multipart/form-data' }, timeout: 90000,
      });
      setResult(data);
      showInterstitial().catch(() => {});
      Alert.alert('Saved to Gallery', 'Your edited image has been saved to Prompt Foundry Gallery.');
    } catch (error) {
      Alert.alert('Edit failed', error.response?.data?.message || error.message || 'Could not edit this image.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="arrow-back" size={22} color={COLORS.text} /></TouchableOpacity>
        <Text style={styles.title}>Image Editor</Text>
        <TouchableOpacity onPress={() => router.push('/gallery')} style={styles.iconBtn}><Ionicons name="images-outline" size={21} color={COLORS.primary} /></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 24) + 28 }}>
        <Text style={styles.intro}>Enhance or resize your own photos. Edited copies are saved to Prompt Foundry Gallery; your original image stays unchanged.</Text>
        <TouchableOpacity style={styles.choose} onPress={chooseImage}>
          <Ionicons name="cloud-upload-outline" size={24} color={COLORS.primary} />
          <Text style={styles.chooseText}>{source ? 'Choose a different image' : 'Choose image from device'}</Text>
        </TouchableOpacity>
        {source && <Image source={{ uri: source.uri }} style={styles.preview} contentFit="contain" />}
        <Text style={styles.section}>Choose an edit</Text>
        {OPERATIONS.map((item) => (
          <TouchableOpacity key={item.id} style={[styles.option, operation === item.id && styles.optionActive]} onPress={() => setOperation(item.id)}>
            <Ionicons name={item.icon} size={22} color={COLORS.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.optionTitle}>{item.title}</Text>
              <Text style={styles.optionDetail}>{item.detail}</Text>
            </View>
            <Ionicons name={operation === item.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={COLORS.primary} />
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={[styles.apply, (!source || working) && { opacity: 0.55 }]} onPress={editImage} disabled={!source || working}>
          {working ? <ActivityIndicator color={COLORS.onPrimary} /> : <Ionicons name="color-wand-outline" size={19} color={COLORS.onPrimary} />}
          <Text style={styles.applyText}>{working ? 'Editing image…' : 'Apply edit & save to Gallery'}</Text>
        </TouchableOpacity>
        {result?.imageUrl && (
          <View style={styles.result}>
            <Text style={styles.section}>Edited image</Text>
            <Image source={{ uri: result.imageUrl }} style={styles.preview} contentFit="contain" />
            <TouchableOpacity style={styles.openGallery} onPress={() => router.push('/gallery')}>
              <Text style={styles.applyText}>Open Gallery</Text>
            </TouchableOpacity>
          </View>
        )}
        <View style={{ alignItems: 'center', marginTop: 18 }}><AdBanner appId="c7097c9d-160e-4926-9988-25e9e9338733" apiBase="https://api.crossindie.com" category="mobile_app" format="card" visible /></View>
        <Text style={styles.note}>Background removal and generative retouching need a separate image-processing provider and are not enabled in this editor yet.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  intro: { color: COLORS.muted, fontSize: 13, lineHeight: 19, marginBottom: 14 },
  choose: { minHeight: 54, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: COLORS.primary, backgroundColor: COLORS.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 14 },
  chooseText: { color: COLORS.primary, fontWeight: '700', fontSize: 13 },
  preview: { width: '100%', height: 280, backgroundColor: COLORS.card, borderRadius: 14, marginBottom: 16 },
  section: { color: COLORS.text, fontWeight: '800', fontSize: 15, marginBottom: 10, marginTop: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, marginBottom: 9 },
  optionActive: { borderColor: COLORS.primary, backgroundColor: 'rgba(201,206,212,0.10)' },
  optionTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  optionDetail: { color: COLORS.muted, fontSize: 11, marginTop: 3 },
  apply: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 15, marginTop: 10 },
  applyText: { color: COLORS.onPrimary, fontSize: 13, fontWeight: '800' },
  result: { marginTop: 18 },
  openGallery: { alignItems: 'center', backgroundColor: COLORS.primary, borderRadius: 12, padding: 13 },
  note: { color: COLORS.muted, fontSize: 10, lineHeight: 15, marginTop: 16, textAlign: 'center' },
});
